---
title: "Cloth 그림자 전용 메시"
date: 2026-12-17
categories: ["렌더 최적화"]
tags: ["Chaos Cloth", "그림자", "UE 5.7"]
---

당신은 모델러다. 고해상도 옷을 사용하려는데, 노멀 베이킹을 하지 않아도 된다는 말을 들었다고 '가정'하자. 행복하다! 두근거리는 마음으로(이래도 되는걸까?!) 하이폴리 메시를 의상 에셋에 적용한다. 양심은 있으니 시뮬레이션 메시(프록시 메시)는 로우폴리로 둔다.

Unlit 뷰로 봤을 때 퍼포먼스 문제가 없었다. 완벽하다.

하지만 그렇지 않다. Lit 뷰로 봤을 때 엄청난 퍼포먼스 부담이 발생할 수 있다. 하이폴리 렌더 메시가 그림자 패스를 아주 무겁게 만들었기 때문이다. 모델러인 당신이 하이폴리 렌더 메시를 포기할 수 없다고 하면, 어떻게든 그림자 패스 부담을 줄일 방법을 찾아야겠다.

그림자용 프록시 메시를 사용해볼까.

## 증상
- GPU 프로파일에서 `ShadowDepths`가 매우 높다.
- 항목을 따라 내려가면 `ShadowDepths` → `RenderVirtualShadowMaps(Non-Nanite)` → `Batched`에 닿는다.
    - VSM이 나나이트가 아닌 메시를 Page에 그리는 자리다.
- 렌더 메시는 어쨌거나 하이폴리로 유지하고 싶다.

예시 `profilegpu` 결과는 아래와 같다.

```
ShadowDepths                                1.30 ms
├─ FVirtualShadowMapArray::BuildPageAllocation  0.10 ms
└─ RenderVirtualShadowMaps(Non-Nanite)      1.16 ms
   └─ Batched                               1.16 ms
      └─ CullingPasses                      0.05 ms
```

`ShadowDepths` 1.30 ms 중 1.16 ms가 `Batched`다.
Batched? 이미 한데 모아 그리고 있다는 뜻이다. 그런데 왜 비쌀까...?

## 환경
| 항목                 | 값                                                  |
| -------------------- | --------------------------------------------------- |
| 엔진                 | UE 5.7                                              |
| 옷                   | Chaos Cloth Asset                                   |
| 그림자               | Virtual Shadow Map(VSM)                             |
| 장면                 | 치마 다섯 벌(같은 옷, 제자리에서 돎) · 바닥         |
| 옷의 렌더 메시       | 나나이트 아님 · 한 벌 정점 277,594 · 패턴 조각 45개 |
| 옷의 시뮬 메시       | 한 벌 정점 912                                      |
| 빛                   | 그림자를 드리우는 빛 셋(디렉셔널 1 · 스포트 2)      |
| 메시 만들기 · 줄이기 | Blender(줄이기는 Decimate Collapse)                 |

- 치마는 Blender에서 만든 예제 에셋이다.

## 배경
### Chaos Cloth — 시뮬 메시와 렌더 메시
Chaos Cloth 옷 한 벌(Cloth Asset)에는 메시가 둘 들어 있다.
- **시뮬 메시**: 물리를 계산하는 저해상도 메시다. 정점은 912개다.
- **렌더 메시**: 화면에 그리는 고해상도 메시다. 주름 · 프릴 · 주머니 등의 디테일도 살아있다. 정점은 277,594다.

둘은 Cloth Asset을 빌드할 때 이어진다. 렌더 정점마다 가장 가까운 시뮬 삼각형을 찾아, 그 삼각형 위 어디쯤(무게중심 좌표 상)에 붙을지 적어 둔다. 실행 중에는 시뮬 메시만 계산하고, 렌더 정점은 대응표대로 시뮬 삼각형을 따라간다.

보통은 Dataflow 그래프에서 시뮬 메시와 렌더 메시를 각각 가져와 Cloth Asset을 만들지만, 여기서의 재현은 이렇게 단순화했다.
1. Blender에서 시뮬 메시와 렌더 메시를 따로 만든다.
2. 각각 FBX로 내보내 언리얼에 가져온다.
3. 작은 C++ 헬퍼로, 둘을 합친 Cloth Asset을 만든다.

### 무엇이 이 패스를 키우나
VSM은 그림자 맵을 작은 Page로 나누고, 필요한 Page만 그린다.

나나이트가 아닌 메시는 'VSM 뷰'마다 한 번씩 그려진다. 디렉셔널 라이트는 클립맵 단계 하나가 뷰 하나이고, 스포트 라이트는 Mip 단계 하나가 뷰 하나다. 한 뷰 안에서 정점 셰이더가 돌고 난 이후 픽셀 셰이더가 유효한 Page에 깊이(Depth)를 기록한다. `Batched`는 여러 빛의 이 작업을 패스 하나로 묶었다는 뜻이다. 빛마다 그리는 일 자체는 그대로 남는 것이다.

이 비용을 키우는 요소는 아래와 같다.

| 요소                  | 무엇                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 정점 · 삼각형 수      | 렌더 메시의 수많은 버텍스가 그대로 그림자 패스에 들어감                                                                                             |
| 그림자를 드리우는 빛  | 빛마다, 빛의 단계(클립맵, Mip)마다 같은 메시를 한 번 더 그림                                                                  |
| 매 프레임 다시 그리기 | 가만히 있는 메시는 그려 둔 Page를 다음 프레임에 다시 씀(캐시). 옷처럼 모양이 바뀌는 메시는 걸친 Page를 매 프레임 지우고 다시 그림 |
| 머티리얼              | Masked, WPO 적용시엔 위치만 쓰는 가벼운 그리기로 바꾸지 못하고 머티리얼(Opacity Mask 등)을 계산하게 됨. WPO는 캐시도 지움.                                  |

가장 빠르게 효과를 볼 수 있는건 첫째 줄, 그림자에 들어가는 정점 수다.

## 목표
- 화면에 보이는 렌더 메시는 그대로 둔다.
- 그림자만 가벼운 메시로 그린다.
- 그림자 메시는 시뮬레이션을 따로 돌리지 않는다. 원래 옷의 시뮬레이션 결과를 공유해서, 시뮬레이션 비용은 늘리지 않는다.

## 해결
1. 그림자 전용 옷 에셋/컴포넌트를 하나 더 둔다.
    - 원래 옷: 화면에 보이고, 그림자는 끈다.
    - 그림자 옷: 화면에 안 보이고, 그림자만 드리운다.
        - `Hidden in Game`을 켜고 `Cast Hidden Shadow`(`bCastHiddenShadow`)를 켠다. 숨긴 프리미티브는 BasePass · Depth · Velocity · Lumen에서 알아서 빠지고, 그림자 판정만 숨김 검사를 건너뛴다.
        - `Visible`을 꺼도 그림자는 나온다. 숨김 옵션들(`Hidden in Game` · 액터 숨김 · `Visible` 끔)은 엔진 안에서 하나로 모여 적용되기 때문이다.
2. 시뮬레이션 결과를 공유한다 — 리더에 바인딩.
    - 그림자 옷 컴포넌트를 원래 옷 컴포넌트에 자식으로 붙인다(attach). 그리고 `SetBindToLeaderComponent(true)`, `SetEnableSimulation(false)`로 둔다.
    - 바인딩된 쪽은 리더(원래 옷)가 계산한 시뮬 정점 위치를 매 프레임 그대로 받는다(`ClothComponent.cpp`).
    - 조건이 하나 있는데, 두 옷의 시뮬 메시(정점 수 · 순서)가 같아야 한다. 받은 입자 위치를 같은 번호의 시뮬 정점에 그대로 넣기 때문이다.
    - 여기까지는 비용이 같다. 그림자 옷의 렌더 메시가 그대로 그림자에 그려지기 때문이다.
3. 그림자 옷의 렌더 메시만 줄인다.
    - Blender에서 렌더 메시를 Decimate(Collapse, 비율 0.2)한다. 경계 · 이음매 정점은 vertex group으로 고정한다.
    - 그림자 옷의 Cloth Asset은 '원래 시뮬 메시 + 줄인 렌더 메시'로 만든다. 대응표는 빌드할 때 줄인 렌더 메시로 새로 만들어진다.

정점을 줄인 결과는 아래와 같다.

| 메시 | 정점 | 비율 |
| --- | ---: | ---: |
| 원래 렌더 메시 | 277,594 | 100 % |
| 그림자 옷의 렌더 메시 | 62,204 | 22.4 % |
| 시뮬 메시 | 912 | 그대로 |

## 비용 · 주의

![원래 표면 대비 그림자 옷의 렌더 메시가 벗어난 거리, Blender에서 렌더](img/fig3_distance.png)  
*Blender에서 두 메시를 겹쳐 렌더한 것이다. 최대 0.43 mm. 눈으로는 못 찾는다.*

정말 얼룩이 안 생길까? 언리얼에서 같은 구도로 확인했다. 치마 한 벌만 남기고, 주름에 자기 그림자가 지도록 빛을 옆으로 눕혔다. 게임을 멈춘 같은 순간에 '원래 옷이 그림자'와 '그림자 옷이 그림자'를 찍어 뺐다.

<div class="figs c3">
<figure><img src="img/self_L_leader.png" alt="왼쪽 빛, 원래 옷이 자기 그림자를 드리울 때" loading="lazy"><figcaption>원래 렌더 메시로 그림자 그림</figcaption></figure>
<figure><img src="img/self_L_shadow.png" alt="왼쪽 빛, 그림자 옷이 자기 그림자를 드리울 때" loading="lazy"><figcaption>그림자 옷 메시(22.4 %)로 그림자 그림</figcaption></figure>
<figure><img src="img/self_L_diff.png" alt="왼쪽 빛, 두 그림의 차이를 8배로 키운 것" loading="lazy"><figcaption>왼쪽 빛 · 차이 × 8</figcaption></figure>
<figure><img src="img/self_R_leader.png" alt="오른쪽 빛, 원래 옷이 자기 그림자를 드리울 때" loading="lazy"><figcaption>원래 렌더 메시로 그림자 그림</figcaption></figure>
<figure><img src="img/self_R_shadow.png" alt="오른쪽 빛, 그림자 옷이 자기 그림자를 드리울 때" loading="lazy"><figcaption>그림자 옷 메시(22.4 %)로 그림자 그림</figcaption></figure>
<figure><img src="img/self_R_diff.png" alt="오른쪽 빛, 두 그림의 차이를 8배로 키운 것" loading="lazy"><figcaption>오른쪽 빛 · 차이 × 8</figcaption></figure>
<figure><img src="img/self_T_leader.png" alt="위 앞 빛, 원래 옷이 자기 그림자를 드리울 때" loading="lazy"><figcaption>원래 렌더 메시로 그림자 그림</figcaption></figure>
<figure><img src="img/self_T_shadow.png" alt="위 앞 빛, 그림자 옷이 자기 그림자를 드리울 때" loading="lazy"><figcaption>그림자 옷 메시(22.4 %)로 그림자 그림</figcaption></figure>
<figure><img src="img/self_T_diff.png" alt="위 앞 빛, 두 그림의 차이를 8배로 키운 것" loading="lazy"><figcaption>위 앞 빛 · 차이 × 8</figcaption></figure>
</div>

빛을 세 방향(왼쪽 · 오른쪽 · 위 앞)으로 바꿔 봐도 차이는 거의 까맸다. 차이가 가장 큰 픽셀이 255 중 18이고, 8을 넘는 픽셀은 0.002 % 이하였다. 이 치마에서는 얼룩도 빛샘도 없었다.

그럼 그림자 메시가 렌더 메시를 얼마나 벗어나야 얼룩이 생길까? 그림자 옷의 머티리얼에 WPO를 넣고, 정점을 노멀 방향으로 같은 거리씩 밀어 봤다. 같은 순간을 멈춰 두고 미는 거리만 바꿔 찍었다.

<div class="figs c3">
<figure><img src="img/off_L_leader.png" alt="주름 경계 둘레, 원래 옷이 그림자를 드리울 때" loading="lazy"><figcaption>원래 렌더 메시로 그림자 그림</figcaption></figure>
<figure><img src="img/off_L_p1.png" alt="주름 경계 둘레, 그림자 옷을 바깥으로 1 mm 밀었을 때" loading="lazy"><figcaption>그림자 옷을 바깥으로 1 mm — 경계만 조금 옮겨감</figcaption></figure>
<figure><img src="img/off_L_p3.png" alt="주름 경계 둘레, 그림자 옷을 바깥으로 3 mm 밀었을 때" loading="lazy"><figcaption>바깥으로 3 mm — 경계에 자글자글한 점</figcaption></figure>
</div>

| 밀기 | 보인 것 | 차이가 8을 넘는 픽셀(빛 세 방향 중 가장 큰 값) |
| ---: | --- | ---: |
| 안쪽 3 · 10 mm | 그늘진 주름에 가는 밝은 줄(빛샘) | 0.7 % · 1.9 % |
| 안쪽 1 mm | 빛샘이 가늘게 보이기 시작 | 0.21 % |
| 0.5 mm(안 · 밖) | 구별하기 어려움 | 0.10 % 이하 |
| 바깥 1 mm | 주름 경계만 몇 픽셀 옮겨감 | 0.40 % |
| 바깥 3 mm | 경계 둘레에 점 얼룩 | 3.0 % |
| 바깥 10 mm | 밝은 면 전체가 어두워짐 | 28 % |

그림자 메시가 튀어나온다고 바로 얼룩이 생기지는 않았다. 1 mm 안쪽에서는 경계가 조금 옮겨갈 뿐이고, 눈에 띄는 얼룩은 3 mm부터였다. 이 치마가 벗어난 거리(최대 0.43 mm)는 허용치 안이었다.

하지만 무차별한 Decimate는 분명 문제를 일으킬 테다. 그러니,
- Vertex Group 등으로 옷 경계부의 Decimate를 방지하고, Decimate 전후 메시 표면의 위치를 비교해보자.
- 엔진 안에서는 Dataflow `Remesh` 노드가 같은 일을 한다. 이때 `bRemeshSim`이 기본으로 켜져 있어 시뮬 메시까지 바뀔 수 있다.

한편, 그림자 옷의 렌더 메시는 그림자를 표현하기 위한 그 어떤 메시여도 상관없다. 시뮬 메시만 같으면 된다.

## 확인
### 시뮬레이션 결과 공유
그림자 옷의 그림자가 원래 옷과 같은 모양으로 휘는지 본다.
1. 치마를 좌우로 흔들어 크게 휘게 한다.
2. 게임을 멈춘다. 같은 순간에서 '원래 옷만 그림자'와 '그림자 옷만 그림자'를 번갈아 찍는다.
3. 그림자 옷을 주황으로 보이게 해서 원래 옷과 겹쳐 본다.

<div class="figs c3">
<figure><img src="img/share_leader.png" alt="멈춘 순간, 원래 옷만 그림자를 드리울 때" loading="lazy"><figcaption>원래 옷의 그림자</figcaption></figure>
<figure><img src="img/share_shadowcloth.png" alt="같은 순간, 그림자 옷만 그림자를 드리울 때" loading="lazy"><figcaption>같은 순간, 그림자 옷의 그림자</figcaption></figure>
<figure><img src="img/share_overlay.png" alt="그림자 옷을 주황으로 보이게 해 원래 옷과 겹친 모습" loading="lazy"><figcaption>그림자 옷(주황)을 겹침</figcaption></figure>
</div>

### 비용
같은 근접 구도에서 조건마다 새로 띄워, 세 번씩 번갈아 측정한 `ShadowDepths` 중앙값이다. 시뮬레이션은 모든 조건에서 원래 옷 한 벌만 돈다.

| 조건 | 화면에 그리는 옷 | 그림자에 그리는 옷 | `ShadowDepths` |
| --- | --- | --- | ---: |
| 원래 옷 | 원래 옷 277,594 | 원래 옷 277,594(같은 컴포넌트) | 1.37 ms |
| 그림자 옷(22.4 %) | 원래 옷 277,594 | 그림자 옷 62,204 | **0.57 ms** |
| 옷 그림자 없음 | 원래 옷 277,594 | 없음 | 0.25 ms |

*치마는 다섯 벌에 대한 측정 결과.*

1.37 ms가 0.57 ms가 됐다!
- 옷 그림자를 모두 끈 바닥 몫 0.25 ms를 빼면, 옷 그림자 몫은 1.12 ms에서 0.32 ms로 줄었다. 29 %가 남았다.
- 정점은 22.4 %가 남았다. 그림자 비용이 정점 수를 거의 그대로 따라간다.

`profilegpu`로 나란히 보면, 줄어든 몫이 거의 다 `Batched`에서 나왔다.

```
                                         원래 옷이 그림자   그림자 옷(22.4 %)
ShadowDepths                                  1.30 ms           0.51 ms
├─ FVirtualShadowMapArray::BuildPageAllocation 0.10 ms          0.10 ms
└─ RenderVirtualShadowMaps(Non-Nanite)        1.16 ms           0.36 ms
   └─ Batched                                 1.16 ms           0.36 ms
      └─ CullingPasses                        0.05 ms           0.05 ms
```

빛 개수도, 그림자 해상도도 건드리지 않고 쉐도우 메시를 도입하는 것으로 문제를 해결할 수 있었다. (다시 한 번 말하지만, 이상할 정도로 하이폴리 메시를 사용하고 있는 경우에만 큰 효과가 있을지도...)
