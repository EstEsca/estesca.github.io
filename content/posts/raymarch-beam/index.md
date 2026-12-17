---
title: "레이마치 빔 머티리얼 최적화"
date: 2026-12-17
categories: ["렌더 최적화"]
tags: ["DMX", "레이마치", "반투명", "Custom 노드", "UE 5.7"]
---

![바닥에서 30° 들어 올린 레이마치 빔](img/preview.jpg)

Q. 조명을 강조하기 위해 빔 메시를 사용하고 싶다. 언리얼의 DMX 플러그인에 레이마치 빔 머티리얼이 존재하니 그것을 써 보자. 아니, 빔 몇 개를 켰을 뿐인데 GPU가 힘들어한다. 빔을 넓게 벌리거나 카메라 쪽으로 돌리면 더더욱. 빔은 원래 이렇게 무거운 걸까?

어느 정도는 그렇다. 레이마치는 본질적으로 반복 계산을 포함하고 있으므로. 그런데 명확한 최적화의 여지가 있던 것도 사실이다. 엔진 플러그인의 반복문에는 원뿔 밖을 건너뛰는 '범위 검사'가 없었다. 빛을 더하지도 않는 스텝을 끝까지, 성실하게 돌고 있던 것이다.

(고백하자면 이번 분석 역시 거의 Claude의 공이다. 나는 그것을 정리할 뿐이다.)

> 나: 빔이 많이 켜지면 왜 이렇게 무거워? 레이마치로 그리는 머티리얼인데, 분석해 줘.
>
> Claude: `M_Beam_Master`의 Custom 노드 `BeamRayMarch`는 원뿔을 감싸는 바운딩 구의 깊이 범위를 처음부터 끝까지 돎.  
> 샘플링하는 곳이 원뿔 밖이면 빛을 더하지 않고 `continue`할 뿐, 씬 깊이 뒤로 들어가도 원뿔을 빠져나가도 반복문을 멈추지 않음.
> `break`가 하나도 없음.

## 환경
- UE 5.7
- DMX 플러그인(`DMXFixtures`)의 기본 레이마치 빔 머티리얼 `M_Beam_Master`.

## 증상
- 레이마치 빔이 많이 켜진 프레임에서 반투명 패스가 GPU 시간을 잡아먹는다.
- 원뿔이 넓을수록, 빔이 카메라를 향할수록 비싸다.

## 원인
- 빔은 늘 원뿔이다. 그런데 레이마치 루프는 원뿔을 보지 않고, 바운딩 구의 깊이 범위를 처음부터 끝까지 돈다.
- 원뿔에 들어가기 전, 원뿔을 빠져나간 뒤, 씬 깊이 뒤(바닥 · 벽 너머)의 스텝은 빛을 더하지 않는다. 그런데도 루프에는 이 스텝들을 건너뛸 범위 검사가 없다.

## 배경
### 빔은 어떻게 그려지나
엔진의 `DMXFixtures` 플러그인에는 무빙헤드 같은 조명 픽스처가 들어 있다. 이 픽스처들이 기본으로 쓰는 빔 머티리얼이 `M_Beam_Master`다. 이 녀석은 원뿔 메시를 반투명으로 그리고, 픽셀마다 시선을 따라 '걸으며' 빛을 쌓는다. 이것이 레이마치다.

레이마치의 개념을 짧게 짚어 보자. 안개 낀 방에서 손전등을 켰다고 하자. 내 눈의 중앙에 빛나는 안개가 보인다. 그 안개의 밝기는 어떻게 계산할까. 내 눈이 향하는 방향으로 움직이며 안개의 밝기를 적분하면 될 것이다. 레이마치는 이 적분을 일정한 간격의 스텝으로 나눠서 수행한다. 조명 빛에는 고보(빔에 무늬를 넣는 판) · 색 · 거리 감쇠가 들어간다. 플러그인의 `M_Beam_Master`에서는 이러한 조명 특성(고보 무늬 등)을 고려한 레이마치가 계산된다.

여기서 짚고 갈 것이 하나 있다. 레이마치 머티리얼이 적용되는 메시는, 자신을 그리는 픽셀에 레이마치 계산을 요구한다. 그런데 이 머티리얼에서 '어느 거리부터 어느 거리까지 샘플링할지'는 코드가 정한다. 문제는 여기에 있었다.

### 비용을 좌우하는 것
빔 하나의 비용은 '메시가 덮는 픽셀 수 × 픽셀당 스텝 수'다.
- 픽셀 수는 원뿔 각, 빔 방향, 카메라와의 거리가 정한다. 원뿔이 넓을수록 비싸서, 24°에서 52°로 벌리면 약 4배가 된다. 카메라를 향한 빔이 가장 비싸다.
- 픽셀당 스텝 수는 스텝 간격과 스텝 구간의 길이가 정한다.

### 이른 탈출과 범위 검사
이른 탈출(early exit)은 루프를 끝까지 돌지 않고, 더 돌아도 결과가 바뀌지 않는 곳에서 `break`로 멈추는 것이다. 레이마치는 반복 계산에 기초하는데, 여기서는 두 곳에서 이른 탈출이 가능하다.
- 씬 깊이 뒤 — 시선이 바닥 · 벽 같은 불투명한 물체에 닿은 뒤. 씬 깊이는 그 픽셀에서 불투명한 물체까지의 깊이다.
- 원뿔 범위 밖 — 원뿔 범위 밖에서는 빔의 밝기가 0이다.

그러려면 스텝 구간 가운데 빛을 더하는 구간의 앞뒤 경계를 알아야 한다. 이 경계를 가려내는 일을 '범위 검사'라고 부르자. 범위 검사를 하면 뒤에서 일찍 멈출 뿐 아니라, 앞에서 늦게 출발할 수도 있다.

## 원본 머티리얼의 레이마치 범위
먼저 원본 머티리얼의 반복 계산은 다음 범위에서 이뤄진다. '어디부터 어디까지 돌지'는 바운딩 구가, '그 스텝에서 빛을 더할지'는 원뿔이 정한다. 구간은 구로 넉넉히 잡고, 원뿔 판정은 루프 안에서 스텝마다 하는 것이다.

원본은 스텝 구간을 '원뿔을 감싸는 바운딩 구'의 깊이 범위로 잡는다. 이 범위를 정하는 것은 `BeamRayMarch`가 아니라, 그 앞에 있는 또 다른 Custom 노드 `NearFarConstants`다. 코드는 짧다.

```hlsl
float3 Bounds;
// 바운딩 구 반지름 = 원뿔(빔 끝 반지름 cOpp, 빔 길이의 절반 cLength)을 넉넉히 감싸는 크기
float BoundSphereRad = sqrt( cOpp*cOpp + cLength*cLength )*1.414;

// 뷰 공간 깊이로, 구 중심 깊이 ± 반지름. 앞쪽은 카메라(0)에서 자름
Bounds.x = abs( max( VSObjPos.z - BoundSphereRad , 0 ) ) ; //NEAR (clamp at cam pos (0))
Bounds.y = abs(VSObjPos.z + BoundSphereRad) ; //FAR
Bounds.z = abs( Bounds.y - Bounds.x ); //Total Distance

return Bounds;
```

반지름은 R = 1.414 × √(cOpp² + cLength²)이다.
- `cOpp`는 빔 끝의 반지름(렌즈 반지름 포함)이다. Opp는 직각삼각형의 '맞은편 변(opposite)'이다. 빔 길이를 밑변(Adj), 끝 반지름을 맞은편 변으로 본 이름이다.
- `cLength`는 빔 길이(`DMX Max Light Distance` × `DMX Beam Visibility Ratio`)의 절반이다.
- 구의 중심 `VSObjPos`는 픽스처가 아니라 원뿔 축의 한가운데다.

그럼 near · far가 그대로 `NDepth` · `FDepth`일까? 아니다. 그래프를 따라가 보면 한 단계를 더 거친다.
1. 카메라 앞 방향으로 near · far만큼 나간 자리에, 카메라를 마주 보는 평면을 하나씩 세운다. 깊이에는 지터(`MF_JitterOffset`)를 조금 더한다.
2. 플러그인 함수 `MF_WSIntersection`이 픽셀의 시선과 두 평면이 만나는 점을 구한다.
3. 만나는 점까지의 시선 거리가 `NDepth` · `FDepth`다. 그 점을 픽스처 로컬 공간으로 옮긴 것이 `NSlice` · `FSlice`다.

결국 원본은 시선마다 구와 만나는 구간을 구하지 않는다. 카메라에서 본 깊이로 '구 중심 − R'과 '구 중심 + R', 두 평면 사이를 통째로 돈다. 구 밖까지 돈다는 뜻이다. 카메라가 바깥에서 이 구 안에 들어오면 구간은 카메라에서부터 시작한다. 빔이 길고 넓을수록 R이 커지니, 카메라가 구 안에 들기도 쉽다.

그리고 루프에는 `break`가 하나도 없다. `BeamRayMarch`는 Custom 노드라 본문이 HLSL 코드다. 흐름은 아래와 같다(실제 코드 몇 줄 + 흐름 주석).

```hlsl
// 바운딩 구의 깊이 구간으로 스텝 수를 정함
uint numSteps = floor((FDepth - NDepth) / StepSize);
for (uint i = 0; i < numSteps; i++) {
    // 스텝 위치를 원뿔 좌표로 바꿈
    ...
    if (any(abs(pos) > 0.5)) continue;   // 원뿔 밖이면 건너뜀 — 멈추지는 않음
    // 씬 깊이에 가까울수록 흐리게(뒤로 가면 0)
    float dClip = saturate((ScDepth - depth) / SoftClipSize);
    // 고보 · 컬러휠을 읽고 감쇠를 곱해 더함
    cumul += (1.f / numSteps) * GoboSample * ColorSample * dClip * invsqr * falloff;
}
```

정리하면, 빛을 더하지 않는 스텝이 세 군데에서 생긴다.
1. 원뿔에 들어가기 전
2. 씬 깊이 뒤
3. 원뿔을 빠져나간 뒤

이는 얼마나 될까? 아래로 꽂는 빔을 옆에서 보면, 진행된 스텝 가운데 원뿔 안은 고작 1.3%였다. 빔이 카메라를 정면으로 향해도 37%에 그쳤다.

거꾸로 말하면, 옆에서 본 빔은 도는 스텝의 98.7%가, 카메라를 향한 빔도 63%가 빛을 더하지 않는 스텝이었다. 스텝 대부분을 허공에 쓰고 있던 셈이다. 물론 원뿔 밖 스텝은 고보를 읽기 전에 `continue`하니, 원뿔 안 스텝보다는 싸다. 그래도 아래 측정에서 반투명 패스가 절반 넘게 줄었으니, 작은 몫은 아니었다.

## 해결 — 범위 검사를 넣자
플러그인 원본은 프로젝트가 아니라 엔진 폴더(`Engine/Plugins/VirtualProduction/DMX/DMXFixtures`)에 있다. 그러니 원본은 두고, 마스터를 복제해 `BeamRayMarch`만 바꾸도록 하자. 스텝 간격은 그대로 두고, 구간의 앞뒤만 자른다.

이 방법은 빔이 원뿔(단면이 사각형인 뿔대) 모양이라는 가정에 기댄다. `M_Beam_Master`의 빔은 늘 이 모양이고, 원본 루프의 '원뿔 밖이면 `continue`' 판정도 같은 모양을 쓴다. 각 스텝에서 '내가 원뿔 안에 있는가'를 묻지 말고, 각 픽셀의 시선에서 '원뿔이 시작하고 끝나는 지점이 어디인지'를 구해 놓자.

1. 원뿔 구간 계산 → 시선이 원뿔에 들어가고 나가는 스텝 번호를 루프 전에 계산한다. 원뿔 안 조건은 스텝 번호에 대한 1차 부등식 6개라서 미리 풀 수 있다. 경계에서는 한 스텝씩 여유를 둔다.
2. 씬 깊이에서 끝 → 구간의 끝을 씬 깊이에서도 자르고, 루프 안에 `break`를 둔다.
3. 불변 계산 밖으로 → 반복마다 같은 계산은 루프 밖으로 뺀다.

고친 HLSL의 흐름은 아래와 같다(바뀐 곳만 코드, 나머지는 주석).

```hlsl
// 바운딩 구의 깊이 구간으로 스텝 수를 정함(원본 그대로)
// 반복마다 같은 계산을 루프 밖으로 뺌
// [범위 검사] 원뿔에 들어가고 나가는 스텝 번호 계산
//   원뿔 안 조건 6개가 스텝 번호에 대해 1차식 → 교집합이 원뿔 안 구간
...
tmax = min(tmax, (ScDepth - NDepth) / StepSize);   // 씬 깊이 뒤는 걷지 않음
uint iStart = (uint)max(floor(tmin) - 1.0f, 0.0f);  // 한 스텝 여유
uint iEnd   = (uint)min(ceil(tmax) + 1.0f, (float)numSteps);
for (uint i = iStart; i < iEnd; i++) {
    if (depth >= ScDepth) break;                    // 이른 탈출
    // 원뿔 좌표로 바꾸고, 밖이면 continue(원본 그대로)
    // 고보 · 컬러휠을 읽고 감쇠를 곱해 더함 — 1/numSteps 그대로
}
```

Custom 노드에 그대로 붙여 넣을 수 있는 전체 HLSL은 글 맨 아래 '부록'에 두었다.

빔 8대를 여러 포즈로 놓고 반투명 패스 시간을 비교한 결과는 아래와 같다.

| | 뒤만 자름 | 앞뒤 자름(범위 검사) |
| --- | --- | --- |
| 반투명 패스 시간 변화 | −10 ~ −52% | −59 ~ −77% |

*뒤만 자름은 비교하려고 함께 시험한 중간 버전(씬 깊이 뒤 · 원뿔 뒤에서 `break`). 여기서 최종적으로 적용한 것은 앞뒤 자름.*

큰 몫은 앞쪽을 자르는 데서 나왔다. 카메라에서 원뿔까지가 돈 거리의 절반쯤이었으니까. 앞뒤 자름에서는 원뿔 구간을 미리 계산하므로, 원뿔 뒤의 `break`도 따로 필요 없다.

이제 원뿔 안만 도는 빔이 완성됐다!

### 직접 바꿔 보기
아래 예제에서는 원뿔 각, 빔 방향, 스텝 간격을 바꿔 가며 원본 · 뒤만 자름 · 앞뒤 자름에서 도는 스텝 수를 볼 수 있다. 네 번째 그래프는 원뿔 각만 바꿨을 때의 추이다. 직접 확인해 보자.

{{< demo "raymarch-beam" >}}

예제는 옆에서 본 2D로 단순화했다. 그래서 줄어드는 비율이 실측보다 크게 나온다. 비율보다는 추이를 보는 용도다.

## 비용 · 주의
- 밝기는 평균이다. 루프는 스텝마다 빛에 `1/numSteps`를 곱해 더한다. 곧 `numSteps`개 샘플의 평균이다.
- 그래서 스텝 간격을 키워 `numSteps`를 줄여도 밝기는 대체로 그대로다(샘플이 충분히 촘촘하면). 다만 여기서는 스텝 간격을 바꿔 룩을 비교하지는 않았다.
- 밝기가 바뀌는 것은 분모의 '구간'을 바꿀 때다. `FDepth`를 씬 깊이로 당겨 구간을 줄이면 `numSteps`는 줄지만, 원뿔 안 샘플 수는 그대로다. 샘플 하나의 몫이 커지니 빔이 밝아진다.
- 범위 검사는 `numSteps`(분모)를 원본 그대로 두고, 도는 범위만 자른다. 건너뛴 스텝은 원래 0을 더하던 스텝이니 룩이 같다.
- 넓은 원뿔은 여전히 비싸다. 화면에서 차지하는 면적이 넓기 때문이다. 범위 검사는 픽셀마다 도는 스텝 수를 줄일 뿐, 그려야 할 픽셀은 그대로 많다. 고친 뒤에도 24°와 52°는 약 4배 차이가 난다.

## 확인 방법
- 원본과 새 머티리얼로 같은 프레임을 찍어 픽셀 차이를 봤다. 차이는 8비트로 2 코드값(2/255) 안이었다. 같은 장면을 두 번 찍었을 때의 노이즈보다도 작았으니, 같은 모습인 셈이다.
- 비용은 같은 장면의 반투명 패스 시간(ms)으로 비교했다.

## 부록 — 전체 HLSL
`M_Beam_Master`를 복제한 뒤, Custom 노드 `BeamRayMarch`의 코드를 아래로 바꿔 끼운다. 입력 이름과 개수는 원본과 같다.

```hlsl
// BeamRayMarch — 범위 검사를 넣은 버전
// 엔진 DMXFixtures 플러그인 M_Beam_Master 의 Custom 노드 `BeamRayMarch` 를 바꾼 것.
// 입력 이름 · 개수(22개)는 원본과 같음. 마스터를 복제해 이 Custom 노드의 코드만 바꿔 끼움.
// 감쇠(invsqr · falloff)는 엔진 원본 식 그대로. 바뀐 곳은 [바뀜] 표시.

// --- 1. 스텝 구간: 원본 그대로. 픽스처를 감싸는 바운딩 구(NearFarConstants)의 깊이 구간 ---
float traversalDepth = FDepth - NDepth ;
uint numSteps = floor(traversalDepth / StepSize) ;
float3 posOffset = normalize(FSlice-NSlice) * StepSize ;

float Adj = AdjOpp.x;
float Opp = AdjOpp.y + ConeRadius;

// --- 2. [바뀜] 반복마다 같은 계산을 루프 밖으로 뺌 ---
float invNumSteps = 1.0f / max((float)numSteps, 1.0f);
float3 invDomain = 1.0f / float3(Opp*2, Opp*2, Adj);
float divBase = ConeRadius / Opp;
float oneMinusDiv = 1.0f - divBase;
float invNumGobos = 1.0f / NumGobos;
float goboOffset = (GoboIndex/NumGobos) + (Time*GoboScrollingSpeed);
float invSoftClip = 1.0f / SoftClipSize;
float invNumColors = 1.0f / NumColors;
float colorOffset = (ColorIndex/NumColors) + ((Time-CurrentTime) * ColorScrollingSpeed);

// --- 3. [바뀜] 범위 검사: 시선이 원뿔(사각뿔대)에 들어가고 나가는 스텝 번호를 미리 계산함 ---
// 원뿔 안 조건 |x| < w(z), |y| < w(z), -Adj < z < 0 은 스텝 번호 t 에 대해 전부 1차식.
// 6 개 반직선의 교집합이 원뿔 안 구간. 한 스텝씩 여유를 두고, 원뿔 안 판정은 루프에 남김.
float c1 = -(Opp - ConeRadius) / Adj;
float3 p = NSlice; float3 v = posOffset;
float tmin = 0.0f, tmax = (float)numSteps; bool okRay = true;
float A6[6]; float B6[6];
A6[0] = -v.z;                B6[0] = p.z + Adj;                    // z > -Adj
A6[1] =  v.z;                B6[1] = -p.z;                         // z < 0
A6[2] =  v.x - c1*v.z;       B6[2] = ConeRadius + c1*p.z - p.x;    // x <  w
A6[3] = -v.x - c1*v.z;       B6[3] = ConeRadius + c1*p.z + p.x;    // x > -w
A6[4] =  v.y - c1*v.z;       B6[4] = ConeRadius + c1*p.z - p.y;    // y <  w
A6[5] = -v.y - c1*v.z;       B6[5] = ConeRadius + c1*p.z + p.y;    // y > -w
[unroll]
for (int k = 0; k < 6; k++)
{
    float A = A6[k]; float B = B6[k];
    if (abs(A) < 1e-6f) { if (B <= 0.0f) okRay = false; }
    else { float t = B / A; if (A > 0.0f) tmax = min(tmax, t); else tmin = max(tmin, t); }
}
// 씬 깊이 뒤는 dClip 이 늘 0 → 끝도 씬 깊이에서 자름
tmax = min(tmax, (ScDepth - NDepth) / StepSize);
uint iStart = (uint)max(floor(tmin) - 1.0f, 0.0f);
uint iEnd   = (uint)min(ceil(tmax) + 1.0f, (float)numSteps);
if (!okRay || tmax <= tmin) { iEnd = iStart; }

float3 cumul = 0;

// --- 4. 걷기: 스텝 간격 · 1/numSteps 는 원본 그대로(바꾸면 밝기가 바뀜) ---
for(uint i = iStart; i < iEnd; i++){
    float depth = NDepth + StepSize * i ;
    if (depth >= ScDepth) break;                 // [바뀜] 이른 탈출: 씬 깊이 뒤

    float3 pos = NSlice + posOffset * i ;
    float dist = length(pos);

    // 원뿔 좌표로 바꿈(원본 그대로)
    pos.z = -pos.z;
    pos *= invDomain;
    float div = pos.z*oneMinusDiv + divBase;
    pos.xy /= div;
    pos.z -= 0.5f;

    if (any(abs(pos) >= 0.5f)) continue;         // 원뿔 밖 스텝은 건너뜀(구간에 한 스텝 여유가 있어 남김)

    float dClip = saturate((ScDepth-depth) * invSoftClip);

    // 고보 · 컬러휠 읽기(원본과 같이 스텝마다 읽음)
    float2 GoboUV = saturate(pos.xy + 0.5f);
    GoboUV.x = GoboUV.x * invNumGobos + goboOffset;
    float GoboSample = TXTpGobo.SampleLevel(TXTpGoboSampler, GoboUV, Level).x ;
    float3 ColorSample = TXTpColor.SampleLevel(TXTpColorSampler, float2(0.5f*invNumColors + colorOffset, 0.5f), 0) * DMXColor;

    // 감쇠(엔진 원본 식)
    float invsqr = 1.0f / (dist*dist);
    float falloff = 1.0f - (dist / MaxDistance);
    cumul += invNumSteps * GoboSample * ColorSample * dClip * invsqr * falloff;
}

return cumul ;
```
