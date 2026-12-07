# 데모 견본 라이선스

이 폴더는 데모 앱의 "견본으로 해 보기" 가 받는 파일이다(`demo/intake/samples.ts`). 저장소의 MIT 라이선스가 아니라
아래 묶음마다의 조건을 따른다. 미리보기 그림(`*/thumbs/`)은 그 묶음의 조건을 따른다. 라이선스는 2026-12-07 에 원문을
다시 읽어 확인했다.

## Format tour (`formats/`)

- 라이선스: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 직접 만든 파일이다. `scripts/samples.mjs formats` 가 그림 · 영상 · 소리를 ffmpeg 의 시험 신호(`testsrc2` ·
  `mandelbrot` · `gradients` · `life` · `sine`)로, PDF · PLY · ZIP 을 `src/test/sample-files.ts` 로, 글 · 표 · 코드를
  스크립트 안의 글로 만든다. 바깥 자료가 들어 있지 않다

## 종류별 묶음

- 라이선스: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 직접 만든 파일이다. 바깥 자료가 들어 있지 않다. `scripts/samples.mjs <묶음>` 이 만든다
  - Images(`images/`): ffmpeg 의 시험 신호(`testsrc2` · `mandelbrot` · `gradients` · `life` · `smptehdbars` ·
    `cellauto`)와 스크립트 안의 SVG
  - Video & audio(`media/`): ffmpeg 의 시험 신호(`testsrc2` · `sine`)와 수식으로 만든 화음(`aevalsrc`)
  - Text & code(`code/`) · Data & documents(`data/`): 스크립트 안의 글과 수식으로 만든 표 · Parquet,
    `src/test/sample-files.ts` 의 PDF · wasm, 의사 난수 바이트
  - 3D models(`models/`): `src/test/sample-files.ts` 가 수식으로 만든 매듭 · 구 · 지형 · 상자 · 곡면
  - CVP Pixel(`fonts/`): `scripts/sample-font.py` 가 5x7 칸에 직접 그린 글자로 만든 글꼴
  - Archives(`archives/`) · Large files(`large/`): 위 묶음의 글 · 그림을 zip · tar · gzip 으로 싸거나 수식으로
    늘린 것
- 미리보기 그림은 CVP Pixel 글꼴로 ffmpeg 가 쓴 것이다

## UCI Occupancy Detection (`occupancy/`)

- 라이선스: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 출처 표기: Candanedo, L. (2016). Occupancy Detection [Dataset]. UCI Machine Learning Repository.
  https://doi.org/10.24432/C5X01N
- 출처: <https://archive.ics.uci.edu/dataset/357/occupancy+detection>
- 원본 파일: <https://archive.ics.uci.edu/static/public/357/occupancy+detection.zip>
- 바꾼 것: cvp-labeling-timeseries 의 견본과 같은 파일이다.
  원본 CSV(`datatest.txt`)를 Parquet 로 바꿨다. 미리보기 그림은 첫 채널을 그린 것이다. 라벨 파일
  (`occupancy.cvp.json`)은 원본의 `Occupancy` 열(재실 0 · 1)을 구간으로 묶어 CVP 매니페스트로 쓴 것이고, 세 파일
  (`occupancy-training` · `occupancy-test` · `occupancy-test2`)의 라벨을 모두 담는다. 이 묶음에는 `occupancy-test` 만
  넣었다

## glTF Avocado (`avocado/`)

- 라이선스: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)(Khronos glTF Sample Assets 의 표기:
  "© 2017, Public. Creative Commons Zero v1.0 Universal — Microsoft for Everything")
- 출처: <https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Avocado>
- 원본 파일: <https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/4995a638c96dbc94376d3d6164e70fee3ac7f7a2/Models/Avocado/glTF-Binary/Avocado.glb>
- 바꾼 것: `scripts/samples.mjs avocado` 가 모델 안의 그림 셋(색 · 거칠기 · 법선)을 2048 px 에서 512 px 로 줄였다(8.1
  MB → 0.6 MB). 기하는 그대로다. 미리보기 그림은 같은 폴더의 `screenshot/screenshot.jpg` 를 줄인 것이다

## Righteous (`righteous/`)

- 라이선스: [SIL Open Font License 1.1](https://openfontlicense.org)(원문: `righteous/OFL.txt`)
- 저작권: Copyright (c) 2011 by Brian J. Bonislawsky DBA Astigmatic (AOETI), with Reserved Font Names "Righteous"
- 출처: <https://fonts.google.com/specimen/Righteous>
- 원본 파일: <https://raw.githubusercontent.com/google/fonts/3340c8f006ecd6142841d9d5579468675d69ee9c/ofl/righteous/Righteous-Regular.ttf>
  · 같은 폴더의 `OFL.txt`
- 글꼴 파일은 고치지 않았다(OFL 은 예약 글꼴 이름을 쓴 채 고친 판을 내지 못하게 한다). 미리보기 그림은
  `scripts/samples.mjs righteous` 가 이 글꼴로 ffmpeg 에 쓰게 한 것이다
