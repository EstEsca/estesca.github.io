---
title: "Device Profile로 머신별 렌더 옵션 묶기"
date: 2026-12-11
categories: ["품질 설정"]
tags: ["Device Profile", "cvar", "UE 5.7"]
---

## 증상
언리얼에는 환경값(CVar)을 설정하기 위한 방법이 여럿 있다. 일단은 각종 Config 파일들이 있다. UserEngine, DefaultEngine, DefaultDeviceProfiles 등등. Console Command를 활용할 수도 있다. C++이나 Level Blueprint 등에 넣어두는 방법도 생각할 수 있을 것이다.

하지만 환경값 설정을 여기저기에 숨겨두는 것은 개발을 피로하게 만든다. 1인 프로젝트의 경우에는 스스로와 사이가 나빠질 뿐이겠지만, 협업 프로젝트에서는 팀원 간의 신뢰를 깨뜨릴지도 모른다. 모두의 머신이 똑같이 작동하면 그나마 다행이다. 하지만 서로 다른 환경값으로 인해 누군가는 A 현상을 보고하고, 다른 누군가는 A가 재현되지 않는다고 하며 각자의 구동 성능까지 다른 경우를 생각해보자. 각 머신에서 의도치 않게 서로 다른 결과가 나타나는 건 끔찍하다.

그런데 반대로, 각 머신에서 의도대로 서로 다른 결과, 서로 다른 옵션을 적용해야 하는 경우도 있을 것이다. 저사양 머신에서는 프리뷰 품질을 보여주고 렌더 머신에서는 최고 품질을 보여줘야 하는 경우.

머신의 종류가 다양할수록 문제는 복잡해진다. 어떤 옵션을 새롭게 프로젝트에 적용해야 하는데, A B 머신에만 적용해야 하고, C D 머신에는 적용하지 않아야 하는 경우! 언리얼스러운 방식으로 이 문제를 어떻게 해결할 수 있을까?

## 해결
### Device Profile
Device Profile은 DefaultDeviceProfiles.ini를 통해 정의한다. 아래는 Profile의 예시다.
```
[Windows DeviceProfile]
BaseProfileName=BaseMachine

[DeviceProfiles]
+DeviceProfileNameAndTypes=BaseMachine,Windows
+DeviceProfileNameAndTypes=LiveMachine,Windows
+DeviceProfileNameAndTypes=RenderMachine,Windows
+DeviceProfileNameAndTypes=LowPerfMachine,Windows

[BaseMachine DeviceProfile]
DeviceType=Windows
+FragmentIncludes=VolumetricFogOn
+CVars=r.MotionBlurQuality=0

[LiveMachine DeviceProfile]
BaseProfileName=BaseMachine
+FragmentIncludes=LowLatency
+CVars=r.LUT.Size=128

[RenderMachine DeviceProfile]
BaseProfileName=BaseMachine
+CVars=r.LUT.Size=256

[LowPerfMachine DeviceProfile]
BaseProfileName=BaseMachine
+CVars=sg.ShadowQuality=0
+CVars=r.Shadow.Virtual.MaxPhysicalPages=512

[VolumetricFogOn DeviceProfileFragment]
+CVars=r.VolumetricFog=1

[LowLatency DeviceProfileFragment]
+CVars=r.OneFrameThreadLag=0
+CVars=r.GTSyncType=1
```

이 중 LiveMachine Device Profile이 정의되는 과정을 살펴보면,
```
[DeviceProfiles]
+DeviceProfileNameAndTypes=BaseMachine,Windows
+DeviceProfileNameAndTypes=LiveMachine,Windows
```
먼저 DeviceProfiles에 Windows Type의 BaseMachine, LiveMachine Device Profile을 추가한다.
```
[BaseMachine DeviceProfile]
DeviceType=Windows
+FragmentIncludes=VolumetricFogOn
+CVars=r.MotionBlurQuality=0
```
이후 BaseMachine을 먼저 정의한다. 여기서는 VolumetricFogOn 조각을 추가하고 있다.
```
[VolumetricFogOn DeviceProfileFragment]
+CVars=r.VolumetricFog=1
```
이 조각은 위와 같이, VolumetricFog 활성화를 명시하는 조각이다. 조각에는 여러 개의 관련 명령어를 넣어둘 수 있다.
```
[LiveMachine DeviceProfile]
BaseProfileName=BaseMachine
+FragmentIncludes=LowLatency
+CVars=r.LUT.Size=128
```
마지막으로 LiveMachine을 정의한다. LiveMachine은 BaseMachine을 기반으로 하는데, LowLatency 조각과 LUT 사이즈 오버라이드가 추가로 설정돼 있다.

Device Profile은 다른 CVar 설정 방법보다 우선순위가 높은 편이기 때문에, 설정한 옵션이 무시될 가능성으로부터 비교적 안전하다. Config 파일은 아래와 같이 설정될 수 있다.

| DefaultEngine.ini | DefaultDeviceProfiles.ini | UserDeviceProfiles.ini |
| ----------------- | ------------------------- | ---------------------- |
| 프로젝트 전역에서 사용될 값   | 머신마다 다르게 적용될 값, 정책 테스트 중인 값 | 배포하지 않고 각자의 머신에서만 사용할 값    |

단, Scalability Group을 설정하는 `sg.*` 환경값은 Device Profile에서의 설정이 안전하지 않다고 한다. 게임 옵션이나 에디터의 Scalability 메뉴에서 고른 값에 덮어씌워질 수 있기 때문이다. Device Profile에서 적용 및 유지해야 하는 값은 `r.*`로 직접 적는다.

이제 C++이나 블루프린트에서 CVar를 '슬그머니' 설정하는 것만 조심하면 된다!
#### -FragmentIncludes
+FragmentIncludes와 쌍을 이루는 명령은 -FragmentIncludes인데, 사용하기 까다로운 면이 있다.
```
[BaseMachine DeviceProfile]
+FragmentIncludes=FogOn

[RenderMachine DeviceProfile]
BaseProfileName=BaseMachine
-FragmentIncludes=FogOn
```
위와 같이 상속 관계로 포함된 Fragment는 뺄 수 '없다'고 한다.
```
; DefaultDeviceProfiles.ini (먼저 읽음)
[RenderMachine DeviceProfile]
+FragmentIncludes=FogOn

; UserDeviceProfiles.ini (나중에 읽음)
[RenderMachine DeviceProfile]
; DefaultDeviceProfiles.ini의 설정이 되돌아감
-FragmentIncludes=FogOn
```
한편, 같은 섹션, 다른 파일에서 포함된 Fragment는 뺄 수 '있다'. 여기서는 UserDeviceProfiles.ini가 나중에 평가되므로, -FragmentIncludes=FogOn이 효력을 갖는다.
### 적용법
Device Profile을 잘 구성한 다음, 이를 게임에 어떻게 적용할 것인가? 아래와 같은 방법이 있다.

| 방법 | 쓰는 법 | 시점 |
|---|---|---|
| 자동 선택 | 이름이 `Windows`, `WindowsEditor` 등인 Device Profile을 정의 | 시작 |
| (CMD, 바로가기)<br>실행 인자 | `-DeviceProfile=RenderMachine` 또는 `-DP=RenderMachine` | 시작 |
| 오버라이드 | `dp.Override RenderMachine` | 실행 중, 콘솔 |
| 되돌리기 | `dp.Override.Restore` | 실행 중, 콘솔 |

#### WindowsEditor, Windows Device Profile
일반적으로 Windows에서 구동하는 빌드본은 'Windows' Device Profile을 갖게 된다. 이와 반대로 언리얼 에디터에 -game 인자를 걸어서 구동하거나, PIE로 실행한 게임은 'WindowsEditor' Device Profile을 갖게 된다.

엔진은 두 프로파일을 아래와 같이 정의한다.

```
; 엔진 BaseDeviceProfiles.ini

...

[Windows DeviceProfile]
DeviceType=Windows
BaseProfileName=

[WindowsEditor DeviceProfile]
DeviceType=Windows
BaseProfileName=Windows
```
따라서 Device Profile을 명시하지 않고 PIE로 게임을 실행하면, Windows Device Profile과 WindowsEditor Device Profile에 추가로 정의된 환경값이 게임에 적용된다.

Windows와 WindowsEditor도 기본적으로 제공되는 Device Profile일 뿐이므로, [Device Profile](#device-profile)에서의 예시처럼 커스텀 Device Profile을 상속받게 할 수 있다. 
#### UserDeviceProfiles
한편, [-fragmentincludes](#-fragmentincludes)에서 미리 봤듯,
UserDeviceProfiles(C:\Users\<사용자>\Documents\Unreal Engine\Engine\Config\UserDeviceProfiles.ini)를 정의하게 되면 각 사용자마다 Device Profile 설정을 오버라이드할 수 있다.
 
예를 들어 내 머신에서 별도의 기동 인자 없이 에디터를 켰을 때 LowPerfMachine Device Profile로 구동하고 싶다면, UserDeviceProfiles에 아래와 같은 값을 넣어줄 수 있다.

```
;내 머신의 UserDeviceProfiles.ini
[WindowsEditor DeviceProfile]
BaseProfileName=LowPerfMachine
```

## 생각
혹시 레벨 블루프린트에서 환경값을 적용하면서 스스로를 괴롭히고 있는 이를 만난다면, Device Profile을 소개해주길 바란다. 인간을 위해서도, 대-AI 시대의 텍스트 기반 작업 워크플로우를 생각해서라도 Device Profile은 매력적인 선택지다. 물론 레벨 블루프린트 때문에 고통받는 케이스를 많이 보지는 못했다.

## 부록
### 환경값 설정 계층별 우선순위
```
Scalability  <  Game Settings  <  Project Settings  <  Device Profile  <  Code  <  Console
```
같은 환경값이 위와 같이 다양한 곳에서 중복 설정될 수 있다. 예를 들면 `r.Shadow.Virtual.MaxPhysicalPages=512`는 Device Profile 또는 Console 상에서 설정될 수 있다. 이때 최종적으로 적용되는 값은 환경값이 설정된 계층의 우선순위를 따른다. 이 경우에선 Console의 우선순위가 높으므로 Console에서 적용한 환경값이 살아남게 된다. 같은 계층에서 같은 환경값이 여러 번 설정된 경우에는 나중에 적용된 환경값이 살아남는다. [여러 종류의 Device Profile에서 환경값이 중복 설정](#userdeviceprofiles)되는 경우다. 단, Device Profile의 상속 관계는 예외다. 부모 Profile이 나중에 읽히더라도 자식 Profile이 정한 값이 유지된다.

Scalability 계층의 우선순위가 가장 낮은 것을 볼 수 있다. `sg.*` 명령을 통한 환경값 설정은 Device Profile에서 설정하더라도 `Scalability` 계층에서 적용된다. 따라서 그룹이 포함하는 `r.` 옵션을 `Project Settings` 등에서 오버라이드할 수 있게 된다.

예를 들어, sg.ShadowQuality=0 (Low)는 아래 값을 Scalability 계층에서 적용한다.
```
r.Shadow.CSM.MaxCascades = 1
r.Shadow.MaxCSMResolution = 512
r.Shadow.DistanceScale = 0.6
...
```
이때, `r.Shadow.MaxCSMResolution = 512`라는 환경값이 유저의 게임 옵션 설정이나 에디터 Scalability 설정에 영향받지 않길 원한다면 Device Profile에 `r.Shadow.MaxCSMResolution = 512`를 명시해 줘야 한다. 그렇지 않고 Device Profile에 `sg.ShadowQuality=0`만을 포함시키면, 그 이후에 적용되는 Scalability 설정에 환경값이 덮어씌워지게 된다.

### Device Profile's'
위에서, 같은 계층에서의 환경값 중복 설정 시 '나중에 호출된 것'이 남는다고 했다. Claude가 ConfigHierarchy.h:9-45에서 찾은 GConfigLayers는 아래 순서로 적용된다고 한다. User 설정을 따로 두고 싶다면, 12~14번을 활용해야겠다.

| 순서 | 레이어                   | 경로 (`{TYPE}` = `DeviceProfiles`)                                        |
| ---- | ------------------------ | ------------------------------------------------------------------------- |
| 1    | AbsoluteBase             | `Engine/Config/Base.ini`                                                  |
| 2    | Base                     | `Engine/Config/Base{TYPE}.ini`                                            |
| 3    | BasePlatform             | `Engine/Config/{PLATFORM}/Base{PLATFORM}{TYPE}.ini`                       |
| 4    | ProjectDefault           | `<프로젝트>/Config/Default{TYPE}.ini`                                     |
| 5    | ProjectGenerated         | `<프로젝트>/Config/Generated{TYPE}.ini`                                   |
| 6    | CustomConfig             | `<프로젝트>/Config/Custom/{CUSTOMCONFIG}/Default{TYPE}.ini`               |
| 7    | EnginePlatform           | `Engine/Config/{PLATFORM}/{PLATFORM}{TYPE}.ini`                           |
| 8    | ProjectPlatform          | `<프로젝트>/Config/{PLATFORM}/{PLATFORM}{TYPE}.ini`                       |
| 9    | ProjectPlatformGenerated | `<프로젝트>/Config/{PLATFORM}/Generated{PLATFORM}{TYPE}.ini`              |
| 10   | CustomConfigPlatform     | `<프로젝트>/Config/{PLATFORM}/Custom/{CUSTOMCONFIG}/{PLATFORM}{TYPE}.ini` |
| 11   | AppSettingsDir           | `{APPSETTINGS}/Unreal Engine/Engine/Config/System{TYPE}.ini`              |
| 12   | UserSettingsDir          | `%LOCALAPPDATA%/Unreal Engine/Engine/Config/User{TYPE}.ini`               |
| 13   | UserDir                  | `문서/Unreal Engine/Engine/Config/User{TYPE}.ini`                         |
| 14   | GameDirUser              | `<프로젝트>/Config/User{TYPE}.ini`                                        |
