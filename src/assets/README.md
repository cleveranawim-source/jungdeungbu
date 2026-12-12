# 동행하는 자 · 감성 펜 드로잉

2026년 12월 12일 선택한 S3의 원화다. 내장 `image_gen`으로 공통 문단과 S3 문단을 줄바꿈으로 연결하고 `transparent_background=true`로 생성했다. 개인 사진·인물 참조는 없다. 1254×1254 PNG 한 장을 아래 영역으로 잘라 투명도를 보존했다. 시안의 큰 WebP를 그대로 두고, 작은 판은 libwebp의 `dwebp`로 PNG를 풀어 `cwebp -resize 360 0 -q 91 -sharp_yuv`로 만들었다. 작은 날짜 전용 step은 폭 220, 품질 93만 쓴다.

|파일|장면|원화 x, y, 폭, 높이|
|---|---|---|
|home|횡단보도와 그림자|24, 10, 568, 436|
|cover|맞잡은 손|650, 4, 582, 442|
|word|창가와 말씀|0, 450, 614, 392|
|news|종이비행기|636, 454, 600, 366|
|teacher|함께 걷는 오르막|16, 846, 582, 408|
|step|운동화|630, 834, 618, 416|

손글씨와 십자가, 밑창은 별도 SVG다. 아래는 실제 생성 입력이다.

## 공통 문단

```text
Use case: illustration-story. Deliver one production-ready TRANSPARENT sprite atlas for the same Korean middle school youth zine, square large canvas, TWO equal columns x THREE equal rows, exactly SIX separate isolated full-color landscape spot illustrations arranged on a regular invisible 2-by-3 grid. Each illustration has an irregular silhouette, a ~3:2 landscape aspect, its subject centered precisely in its own cell, generous true transparent air gap on ALL sides, never touching other images or outer edges. No tile backgrounds, frames, boxes, borders, gridlines, labels, watermarks or shadows around the illustrations. It's important that no parts cross the center guides. Transparent background will be placed over bright cyan, mint or lemon paper. No logos, brands, cute features, animals, hearts, sparkles, cherubs, religious clipart, captions, or photos. Make it a memorable collectible graphic piece a cool 15-year-old would actually put on their notebook.
```

## S3 감성 펜 드로잉

```text
ART DIRECTION: Sensitive, minimalist thin black ink life studies for a contemporary indie Seoul record sleeve. An artist's pocket diary, delicately economical lines like a 0.25mm black technical fineliner, a little fine cross hatching, broken observational contours, mostly transparent unfilled negative space and just a few flat white highlights. Make the darkest black lines decisive and readable, no wash or gradients. In EACH vignette only one short fluorescent yellow highlighter gesture. No other hues! A quiet, thoughtful, cinematic moment, natural grown adolescent proportions (7 heads, tiny heads, long legs, no faces). Absolutely NO TEXT or handwriting. No border or white sticker outline. Vary size and point of view.
TOP LEFT: wide cinematic back view of two Korean 15-year-old friends in loose windbreakers and wide trousers with school backpacks walking side by side in step AWAY from us, on the end of a short section of pedestrian crossing. Small FULL length figures in upper middle, behind them their very long, bold, elongated black ink shadows reach diagonally across ground towards lower left meeting like joined hands. One bright lemon highlighter stroke crossing both shadows. Two spare lines for pavement and curb. NO skyline.
TOP RIGHT: very intimate closeup of two friends' relaxed hands clasped, one oversized hoodie sleeve from upper left and one from upper right with distinctive cuff stitching, natural anatomy, connected center. Single yellow stroke underneath, no faces.
MIDDLE LEFT: perspective of a thin open book on a sunny windowsill, a small pressed leaf tucked into the crease beside a narrow bookmark ribbon, the fine ink lines of text are tiny illegible horizontal marks, one line underlined in bright yellow. Thin cast shadow in hatching.
MIDDLE RIGHT: a folded paper plane sailing from left to upper right over a tiny line of distant city rooftops and a telephone pole and fine wires, loose curving trail. A single stroke of yellow on the wing.
BOTTOM LEFT: THREE distant small elongated figures, a pair of teenagers with backpacks and a slightly taller teacher along an uphill sidewalk with a delicate railing, minimal lines of road, their long shadows link, one yellow dash.
BOTTOM RIGHT: overhead study of two realistic well-worn lace-up canvas sneakers side by side as if looking down at your own feet, toes pointing forward, a yellow line across pavement. No logos.
```
