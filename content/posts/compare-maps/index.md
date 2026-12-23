---
title: "비교에 사용되는 Map 아이디어 정리"
date: 2026-12-23
categories: ["성능 측정"]
tags: ["비교", "하이패스", "밴딩", "FLIP", "UE 5.7"]
---

[MRQ와 LUT와 밴딩](../lut-banding/)을 쓰던 때의 일이다. 톤매핑에 쓰이는 LUT의 크기(`r.LUT.Size`)가 다른 두 렌더 프레임을 비교해야 했다. 원본 프레임(위) 둘은 언뜻 봤을 때 큰 차이가 없어 보인다.

<div class="figs" id="첫머리-그림">
<figure><img src="img/render-lut16.jpg" alt="LUT 16으로 렌더한 둥근 빛" loading="lazy"><figcaption>A: LUT 16</figcaption></figure>
<figure><img src="img/render-lut256.jpg" alt="LUT 256으로 렌더한 둥근 빛" loading="lazy"><figcaption>B: LUT 256</figcaption></figure>
<figure><img src="img/residual-lut16.jpg" alt="A의 하이패스 맵에 드러난 동심원 밴딩" loading="lazy"><figcaption>A의 하이패스 맵</figcaption></figure>
<figure><img src="img/residual-lut256.jpg" alt="B의 하이패스 맵" loading="lazy"><figcaption>B의 하이패스 맵</figcaption></figure>
</div>

하지만 그렇지 않다.

A에는 명료한 동심원 밴딩이 존재한다. 이를 명료하게 보여주는 것이 아래의 '하이패스(High-pass)' 맵이다. 이와 같이 적절한 후처리를 통해 이미지의 특성을 명료하게 뽑아낼 수 있다.

이 글에서는 원본 이미지 두 장을 여러 가지 맵으로 비교해 본다.

## 픽셀 값

8비트 이미지의 픽셀은 0부터 255까지의 정수 밝기값을 갖는다. 이것을 '코드값'이라고 부르자.

<div class="figs">
<figure><img src="img/code-render-lut16.jpg" alt="렌더 A와 값을 읽은 위치" loading="lazy"><figcaption>A: LUT 16</figcaption></figure>
<figure><img src="img/code-render-lut256.jpg" alt="렌더 B와 값을 읽은 두 위치" loading="lazy"><figcaption>B: LUT 256</figcaption></figure>
<figure><img src="img/code-steps.jpg" alt="저장 전과 저장 후의 코드값 그래프" loading="lazy"><figcaption>① B의 짧은 구간. 매끈하던 값이 8비트로 저장되며 계단이 된다</figcaption></figure>
<figure><img src="img/code-diff.jpg" alt="A 빼기 B의 그래프" loading="lazy"><figcaption>② 같은 줄에서 A가 B보다 얼마나 밝은지</figcaption></figure>
</div>

<span id="디더링"></span>①의 계단은 고르지 않고 들쭉날쭉하다. MRQ가 이미지를 8비트로 저장할 때 소수점 아래 값을 무작위로 올리거나 내리기 때문이다(디더링). 예를 들어 코드값=37.3인 픽셀은 저장 과정에서 열 번 중 세 번은 38이, 일곱 번은 37이 된다. 앞으로의 이미지에서 보일 자글자글한 노이즈의 정체다.

## 눈으로 비교하기

두 이미지의 다른 점을 찾을 때 가장 먼저 하게 되는 건 '확대'다. 그림이 어두우면 밝기나 대비를 올려 보기도 한다.

<div class="figs">
<figure><img src="img/zoom-lut16.jpg" alt="A의 일부를 확대하고 대비를 올린 모습" loading="lazy"><figcaption>A, 확대 + 대비 4배</figcaption></figure>
<figure><img src="img/zoom-lut256.jpg" alt="B의 일부를 확대하고 대비를 올린 모습" loading="lazy"><figcaption>B, 확대 + 대비 4배</figcaption></figure>
</div>

사실 이번 케이스는 별도의 이미지 확대 및 이동 없이도 이미지의 차이를 눈으로 확인할 수 있다. 그래도 확대한 이미지를 나란히 배치해보면 차이가 더 명료해진다.

두 이미지를 같은 위치에 겹쳐 놓고 비교해보는 것도 흔히 사용되는 방법이다. (NVIDIA는 이와 같은 이미지/영상 비교를 위한 유틸리티, ICAT을 제공한다.)

{{< demo "ab-wipe" >}}

대비를 올리지 않아도 선 양쪽의 밝기가 다르다. 번갈아 보면 A에서만 둥근 경계가 나타났다 사라진다.

하지만 여전히, 두 이미지가 '얼마나' 다른지 기술하기는 어렵다.

## 차이(Difference) 맵: 빼 보기

두 이미지가 얼마나 다른지 알고 싶다면, 둘을 빼면 된다. 같은 위치의 픽셀끼리 A − B를 계산한 것이 차이 맵이다.

<div class="figs">
<figure><img src="img/diff-abs.jpg" alt="A 빼기 B의 절댓값" loading="lazy"><figcaption>절댓값(40배). 밝을수록 많이 다르다</figcaption></figure>
<figure><img src="img/diff-signed.jpg" alt="부호를 살린 A 빼기 B" loading="lazy"><figcaption>부호를 살림. 빨강은 A가 밝고, 흰색은 같다</figcaption></figure>
</div>

절댓값 버전은 '둘이 얼마나 다른지'만 보여 준다. 부호를 살리면 '둘 중 어느 쪽이 밝은지'까지 보인다. 여기서 부호 버전의 색은 A − B의 값이 클수록 빨강, 0이면 하양, 그보다 작을수록 파랑이다. A가 B보다 어두운 곳은 사실상 없고, A가 평균 2.73 코드값만큼 밝았다.

<span id="lut-근사"></span>차이 맵이 고리 모양인 이유는 LUT와 관련이 있다. LUT는 톤 커브를 몇 군데에서만 계산해 두고, 그 사이의 값은 선형으로 근사한다. LUT의 크기가 작을수록(A) 근사에 의한 오차가 + 방향으로 커짐을 확인할 수 있다.

그런데 차이 맵에는 아쉬운 점이 두 가지 있다.

1. 기준이 되는 B가 있어야 한다. 실전에서는 렌더 이미지 하나만 두고선 '여기에 밴딩이 있나?'를 물을 때가 많다.
2. 차이의 크기는 알려 주지만, 그중 무엇이 밴딩으로 느껴질지는 정확히 말해주지 못한다.

## 하이패스 맵: 이미지 하나에서 밴딩 찾기

그래서 하이패스 맵이 필요하다! 만드는 법은 간단하다. '원본 버전'에서 '블러 버전'을 뺀다. 이는 포토샵 등에서의 High Pass 필터와 원리가 같다.

원본 이미지에서나 블러된 이미지에서나 밝기의 큰 흐름(그라데이션)은 같다. 반면 몇 픽셀 사이에서 기울기가 꺾인 곳(여기서는 밴딩이 의심되는 곳)은 블러된 이미지에서만 뭉개져 값을 잃는다. 이제 둘을 빼면 큰 흐름은 사라지고 기울기가 꺾이는 곳만 값이 남는다!

![원본에서 흐리게 만든 원본을 빼면 하이패스 맵이 된다](img/residual-steps.jpg)

*①에서 ②를 빼면 ③이 된다. 그래프에서 −0.4로 꺼진 곳이 그림의 어두운 선이다.*

하이패스 맵에서 밴딩 구간은 고작 −0.4 코드값이다. 시각화를 위해 큰 수(40)를 곱하고, 음수도 보이도록 코드값=0을 중간 회색으로 옮겨보자. [글 첫부분의 하이패스 맵](#첫머리-그림)이 나온다.

얼마나 흐리게 할지(반경 σ)에 따라 결과가 달라진다. 수치를 직접 바꿔 보자.

{{< demo "residual-map" >}}

*프리셋 `σ 작게`와 `σ 크게`를 눌러 보자.*

블러 반경이 너무 작으면 밴딩이 드러나지 않는다. 하지만 반경이 너무 크면 밴딩이 굵게 번지고, 밴딩이 아닌 밝기 변화까지 남는다. 이 글의 렌더에는 `σ=4`를 썼다.

### 고리라고 다 밴딩은 아니다

[첫머리의 그림](#첫머리-그림)을 다시 보면 B의 하이패스 맵에도 옅은 고리가 있다. 그럼 B에도 밴딩이 있는 걸까? 아니다. [앞에서 본 디더링](#디더링)의 알갱이가 센 곳과 약한 곳이 번갈아 놓여 고리처럼 보일 뿐이다.

<div class="figs c3">
<figure><img src="img/dither-rings-source.jpg" alt="B의 원본에서 같은 곳을 같은 배율로 확대한 모습, 고리가 보이지 않음" loading="lazy"><figcaption>B의 원본, 확대</figcaption></figure>
<figure><img src="img/dither-rings.jpg" alt="B의 하이패스 맵을 확대한 모습, 알갱이가 센 띠와 약한 띠가 번갈아 나옴" loading="lazy"><figcaption>같은 곳의 하이패스 맵</figcaption></figure>
<figure><img src="img/dither-rings-guide.jpg" alt="같은 곳에서 알갱이가 약한 띠를 따라 선을 그은 모습" loading="lazy"><figcaption>노이즈가 적은 곳을 따라 그은 보조선</figcaption></figure>
</div>

*보조선은 저장 전 코드값이 정수인 곳을 따라 그렸다. 코드값=37.0인 지점에서는 디더링(노이즈)이 없고, 37.5에서 가장 강하다. 하지만 주변과 평균을 내면 두 곳 모두 저장 전 밝기로 돌아간다.*

|                   | (실제) 밴딩                     | 디더링 고리                    |
| ----------------- | ------------------------ | ------------------------------ |
| 생김새            | 선이 주변보다 어둡거나 밝음 | 알갱이가 센 곳과 약한 곳이 번갈아 나옴 |
| 평균 밝기         | 주변과 다름              | 주변과 같음                    |
| 한 번 더 블러 적용 시 | 여전히 띠가 남음                     | 띠가 사라짐                         |

마지막 줄대로 A와 B의 하이패스 맵에 한 번 더 블러를 적용해보자.

<div class="figs" id="한-번-더-블러">
<figure><img src="img/residual-smooth-lut16.jpg" alt="A의 하이패스 맵을 한 번 더 흐리게 한 모습" loading="lazy"><figcaption>A: 밴딩이 남는다</figcaption></figure>
<figure><img src="img/residual-smooth-lut256.jpg" alt="B의 하이패스 맵을 한 번 더 흐리게 한 모습" loading="lazy"><figcaption>B: 고리가 사라진다</figcaption></figure>
</div>

### 기울기 맵

하이패스 맵이 '어디서 꺾이는지'를 보여 준다면, 기울기 맵은 '꺾인 양쪽이 어떻게 다른가'를 보여 준다. 밝기가 픽셀마다 얼마나 빠르게 변하는지를 그린 것이다.

<div class="figs">
<figure><img src="img/gradient-lut16.jpg" alt="A의 기울기 맵, 세 구역으로 나뉨" loading="lazy"><figcaption>A: 세 구역으로 나뉜다</figcaption></figure>
<figure><img src="img/gradient-lut256.jpg" alt="B의 기울기 맵, 매끈하게 변함" loading="lazy"><figcaption>B: 매끈하게 줄어든다</figcaption></figure>
</div>

A의 세 구역은 LUT에 [미리 계산해 둔 지점](#lut-근사)으로 나뉜 구간이다. 각 지점을 선형으로 보간했으니 각 영역 안에서의 기울기는 거의 같고, 영역마다 기울기가 다르다.

## 숫자 하나로 표현하기

LUT 크기를 16, 32, 64, 128, 256으로 바꿔 가며 렌더했다고 하자. 우리의 측정 결과를 데이터화하려면 그림보다 숫자가 편리하다. 가장 쉬운 방법은 하이패스 맵이 얼마나 흔들리는지, 곧 표준편차를 구하는 것이다.

표준편차는 값들이 평균에서 보통 얼마나 떨어져 있는지를 나타낸다. 각 픽셀 값에서 평균을 빼고, 제곱해서 평균을 낸 다음, 제곱근을 구하면 된다. 파이썬을 활용하면 아래와 같다.

```python
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

def blur(x):
    return gaussian_filter(x, 4, mode="nearest")   # σ=4

rgb = np.asarray(Image.open("render.png").convert("RGB"))
y = rgb @ [0.2126, 0.7152, 0.0722]   # 밝기(코드값)
highpass = y - blur(y)

print(highpass.std())         # 하이패스 맵의 표준편차
print(blur(highpass).std())   # 한 번 더 블러한 뒤
```

| LUT 크기                 | 16 (A)    | 32     | 64     | 128    | 256  (B)  |
| ------------------------ | ------ | ------ | ------ | ------ | ------ |
| 하이패스 맵의 표준편차       | 0.307  | 0.304  | 0.302  | 0.303  | 0.303  |
| 하이패스 맵 블러 버전의 표준편차    | 0.0245 | 0.0181 | 0.0148 | 0.0128 | 0.0125 |

*LUT 크기별 하이패스 맵(σ=4)의 표준편차*

[맵을 눈으로 볼 때에는](#첫머리-그림) LUT 간 렌더 이미지, 하이패스 맵의 차이가 뚜렷했다. 하지만 하이패스 맵의 표준편차는 서로 비슷하다. 이는 화면 전체에 깔린 디더링 노이즈가 가는 밴딩의 정보를 가려버렸기 때문이다. 시끄러운 식당에서 지향 없이 소음을 측정하면 옆 사람의 속삭임이 별 차이를 주지 않는 것과 같다.

그러면 노이즈를 먼저 지워보자. [앞에서 디더링 고리를 지운 방법](#한-번-더-블러)대로다. 그랬더니 LUT 크기에 따른 명확한 경향이 드러난다. LUT가 커질수록 지표값이 줄어들고, 128과 256은 거의 같은 값을 보여준다.

### 흔히 쓰이는 지표

이미지의 차이를 기술하기 위해 쓰이는 다른 지표도 있다. PSNR과 SSIM은 두 이미지가 얼마나 '가까운지'를 말해준다.

| 지표 | 계산법 | 읽는 법 |
| ---- | --------------- | ------- |
| PSNR | 같은 위치의 픽셀끼리 얼마나 다른지를 화면 전체에서 평균 | 클수록 비슷함(dB) |
| SSIM | 그림을 7 × 7 px 조각으로 나눠 보며 밝기 · 대비 · 무늬가 얼마나 닮았는지를 평균 | 1이면 같음 |

LUT 256을 기준으로 계산한 결과는 아래와 같다.

| LUT 크기 | 16 (A)    | 32     | 64     | 128    | 256 (B, 기준)   |
| -------- | ------ | ------ | ------ | ------ | ------ |
| PSNR     | 37.9 dB | 48.7 dB | 56.8 dB | 64.0 dB | ∞      |
| SSIM     | 0.9918 | 0.9978 | 0.9985 | 0.9996 | 1      |

*`LUT 크기 = 256`은 자기 자신과 비교한 값이다. 차이가 0이라 PSNR은 무한대가 된다.*

둘 다 순서는 맞혔다. 하지만 PSNR 37.9 dB가 밴딩 때문인지, 전체가 조금 밝아져서인지는 숫자만 보고 알 수 없다. 이를 확인해 보자면—

<div class="figs c3">
<figure><img src="img/nine-source.jpg" alt="위에서부터 50, 60, 70인 9픽셀 이미지" loading="lazy"><figcaption>원본</figcaption></figure>
<figure><img src="img/nine-shift.jpg" alt="모든 픽셀에 3을 더한 이미지" loading="lazy"><figcaption>가: 모든 픽셀에 +3</figcaption></figure>
<figure><img src="img/nine-spot.jpg" alt="한가운데 픽셀에만 9를 더한 이미지" loading="lazy"><figcaption>나: 한가운데만 +9</figcaption></figure>
</div>

*9픽셀짜리 이미지. 숫자는 코드값, 그 밑의 +3과 +9는 원본과의 차이다.*

| 원본과 비교 | 가 | 나 |
| ----------- | --- | --- |
| 차이의 제곱 평균(MSE) | 3² × 9 ÷ 9 = 9 | 9² × 1 ÷ 9 = 9 |
| PSNR | 38.6 dB | 38.6 dB |
| SSIM | 0.9988 | 0.9585 |

PSNR은 차이를 제곱해 평균 낸 값(MSE)으로 계산한다. `10 × log10(255² ÷ MSE)`이다. (가)와 (나)는 MSE가 같으니 PSNR도 같다. 이 지표는 고르게 밝아진 것과 점 하나가 튄 것을 구별하지 못한다.

SSIM은 밝기(평균), 대비(표준편차), 무늬(함께 오르내리는 정도)를 따로 비교해 곱한다. (가)는 평균만 조금 달라졌으니 거의 1이다. (나)는 원본에 없던 점이 생겨 무늬 점수가 깎인다. 하지만 SSIM도 숫자 하나로 된 지표일 뿐, 어디에 무엇이 있는지는 말해 주지 않는다.

### 밴딩 전용 점수, CAMBI

넷플릭스가 만든 [CAMBI](https://github.com/Netflix/vmaf/blob/master/resource/doc/cambi.md)라는 지표가 있다. 기준 없이 이미지 하나만으로 밴딩의 세기를 점수로 낸다. 0이면 밴딩이 없고, 5쯤부터 눈에 거슬리기 시작한다고 한다.

CAMBI가 잘하는 것은 영상을 압축할 때 생기는 밴딩이다. 하늘이나 안개처럼 매끈한 곳이 몇 단계로 뭉쳐 '계단'이 된 경우다. [사람이 직접 보고 매긴 점수와도 잘 맞는다](https://arxiv.org/abs/2102.00079)고 한다. 그라데이션을 인코딩할 때, 노이즈를 섞어 계단을 풀어 주면(디더링) CAMBI 점수가 뚝 떨어진다. 비트레이트나 노이즈 세기를 바꿔 가며 인코딩 결과를 비교할 때 활용하면 편리하다.

다만 값을 믿기 어려운 경우도 있다. 여기서의 사례처럼 밴딩이 값-계단형이 아니라 기울기-계단형인 경우다. 그럴 때는 [하이패스 맵](#하이패스-맵-이미지-하나에서-밴딩-찾기)을 함께 보자.

## 사람 눈 특성까지 고려하기

지금까지의 맵은 코드값만 계산했다. 하지만 코드값이 달라도 눈에 띄지 않을 수도, 작은 차이가 유독 거슬릴 수도 있다. 이런 눈의 특성을 흉내 내는 맵도 있는데, NVIDIA의 FLIP과 케임브리지대의 ColorVideoVDP다.

둘 다 차이 맵처럼 기준 이미지가 반드시 있어야 한다. 사람 눈의 성질을 계산에 넣는다는 점도 같지만, 그 범위가 다르다.

| 고려하는 눈의 성질 |  | FLIP | ColorVideoVDP |
| --------- | ----------- | ---- | ------------- |
| 거리에 따른 상의 크기 변화 | 멀리서 보면 무늬가 촘촘해 보인다 | O | O |
|  | 고운 알갱이는 뭉개져 안 보인다 | O | O |
| 변화량과 인지력 | 완만하게 밝아진 것은 알아채기 어렵다 | **X** | O |
| 복잡도와 인지력 | 복잡한 곳에서는 작은 차이가 묻힌다 | **X** | O |

ColorVideoVDP는 [현실의 모니터 사양과 환경](https://github.com/gfxdisp/ColorVideoVDP#display-specification)까지 계산에 넣는다. 모니터의 크기, 해상도, 최대 밝기, 주변 조명, 보는 거리를 정해 주면 코드값을 '화면이 실제로 내는 빛'으로 바꿔 비교한다. 그래서 같은 두 이미지라도 모니터가 다르면 결과가 달라진다. FLIP은 이 가운데 픽셀이 눈에 얼마나 촘촘하게 보이는지만 받는다.

B를 기준으로 A를 비교한 결과는 아래와 같다.

<div class="figs">
<figure><img src="img/flip.jpg" alt="FLIP 맵, 넓은 고리가 밝음" loading="lazy"><figcaption>FLIP. 밝을수록 다르다(가장 밝은 색 = 0.127)</figcaption></figure>
<figure><img src="img/cvvdp.jpg" alt="ColorVideoVDP 맵, 밴딩 위치가 빨강과 초록" loading="lazy"><figcaption>ColorVideoVDP. 파랑 → 초록 → 빨강으로 갈수록 눈에 잘 띈다</figcaption></figure>
</div>

이 경우 두 맵은 서로 정반대의 곳을 가리킨다. FLIP은 넓게 밝아진 곳을 크게 보고, 밴딩이 있는 곳은 0에 가깝다고 한다. 이에 반해 ColorVideoVDP는 밴딩을 콕 집어낸다.

그러니 밴딩을 찾으면서 FLIP만 봤다면 정작 밴딩이 일어난 곳에서 문제를 파악하지 못할 수도 있다. 거꾸로 ColorVideoVDP로는 화면 전체가 고르게 밝아졌다는 사실을 알기 어렵다.

물론 둘 다 사람을 흉내 낸 계산일 뿐이니, 사람 눈에 문제가 없는지는 사람이 봐야 한다.

## 맵 요약

| 알고 싶은 것 | 사용할 맵/지표 | 기준 이미지 필요 | 함정 |
| ------------ | -------------- | ---------------- | ---- |
| 차이 유무 | 겹쳐 보기 · 번갈아 보기 | O | 얼마나 다른지는 알 수 없음 |
| 차이의 크기 | 차이 맵 | O | 밴딩으로 느껴질지는 알 수 없음 |
| 밴딩의 위치 | 하이패스 맵 | X | [디더링 고리](#고리라고-다-밴딩은-아니다)와 헷갈리기 쉬움 |
| 밴딩의 기울기 | 기울기 맵 | X | 밝기 자체는 알 수 없음 |
| 밴딩의 세기 | 하이패스 맵 블러 버전의 표준편차 | X | 밴딩의 위치와 모양은 알 수 없음 |
| 전체 유사도 | PSNR · SSIM | O | 차이의 종류는 알 수 없음 |
| 압축 밴딩 | CAMBI | X | 기울기-계단형에는 부정확함 |
| 체감 차이 | FLIP | O | 밴딩을 놓칠 수 있음 |
| 거슬리는 곳 | ColorVideoVDP | O | 고르게 밝아진 것은 놓치기 쉬움 |

## 생각

숫자는 그림보다 믿음직스러운 경우가 많다. 하지만 그 숫자가 어떤 의미를 가질 수 있는지, 당연히, 잘 이해해야 한다. MRQ 렌더에 의한 밴딩을 해결하기 위해, Claude는 '밴딩을 잡을 때 CAMBI가 잘 쓰인다'며 이 지표를 측정했다. 그 지표가 분명 유용한 정보를 전해주긴 했으나, 나는 이 지표가 커버할 수 있는 지점과 그렇지 못한 지점을 잘 구분해야 했다. 아래는 이 포스트의 마무리 시점에 Claude가 남긴 명언이다. 쓸데없이 추상적이고 형이상학적인 이야기를 하는 것 같으면서도, 'CAMBI가 무엇을 내어주지 않는지' 잘 이해했어야 했다고, 나를 혼내는 것 같다.

> 맵을 만드는 일은 무언가를 버리는 일이다. 큰 흐름을 버려야 꺾인 곳이 보이고, 위치를 버려야 숫자 하나가 남는다. 그렇다면 비교할 때 먼저 물어야 할 것은 '몇 점인가'보다 '이 맵은 무엇을 버렸나'가 아닐까.

## 비고

- 렌더: MRQ, 8비트 PNG. 두 이미지는 `r.LUT.Size`만 다르다. 맵은 광원 위쪽의 960 × 395 px만 잘라 썼다.
- FLIP: `flip-evaluator` 1.7, 시야 1도에 67픽셀(기본값).
- ColorVideoVDP: `cvvdp` 0.5.8, 24인치 FHD 모니터(최대 200 cd/m²)를 0.6 m에서 보는 조건.
- CAMBI: ffmpeg의 `libvmaf` 필터로 계산할 수 있다.
- 출처(by Claude): [NVIDIA FLIP](https://research.nvidia.com/publication/flip) · [ColorVideoVDP](https://www.cl.cam.ac.uk/research/rainbow/projects/colorvideovdp/) · [CAMBI 공식 문서](https://github.com/Netflix/vmaf/blob/master/resource/doc/cambi.md) · [CAMBI 논문](https://arxiv.org/abs/2102.00079)
