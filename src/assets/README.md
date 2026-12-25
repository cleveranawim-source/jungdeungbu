# 함께 지어져 가는 우리 · 돌이 만나는 문

내장 `image_gen`에 `transparent_background=true`로 아래 입력을 한 번 보냈다. 개인 사진이나 참조 이미지는 쓰지 않았다. S3 가는 펜선의 1254×1254 투명 PNG 한 장을 왼쪽 위 기준 픽셀 좌표로 잘랐다.

|파일|장면|x, y, 폭, 높이|
|---|---|---|
|home|돌문 앞 두 친구|20, 10, 596, 426|
|cover|돌을 주고받는 손|642, 16, 584, 422|
|word|돌창에 펼쳐 둔 책|26, 444, 588, 398|
|news|아치 창에 걸린 두 장의 소식|636, 440, 592, 398|
|teacher|돌담 너머를 보는 선생님과 학생들|6, 854, 626, 398|
|step|돌 틈에서 자라는 가지|660, 844, 564, 408|

각 장면을 원화에서 직접 `cwebp -crop X Y W H -resize WIDTH 0 -sharp_yuv -m 6 -q 84 -alpha_q 77 atlas.png -o NAME.webp`로 내보냈다. 기본 폭은 560px, `-small.webp`는 360px다. 출석 그림 `step.webp`는 360px 한 판만 쓴다. 표어와 돌문 표시, 날짜가 들어가는 돌, 홈의 지붕 위 십자가를 짚는 선은 별도 SVG다.

## 실제 생성 입력

```text
Use case: illustration-story. Deliver one production-ready TRANSPARENT sprite atlas for the same Korean middle school youth zine, square large canvas, TWO equal columns x THREE equal rows, exactly SIX separate isolated full-color landscape spot illustrations arranged on a regular invisible 2-by-3 grid. Each illustration has an irregular silhouette, a ~3:2 landscape aspect, its subject centered precisely in its own cell, generous true transparent air gap on ALL sides, never touching other images or outer edges. No tile backgrounds, frames, boxes, borders, gridlines, labels, watermarks or shadows around the illustrations. It's important that no parts cross the center guides. Transparent background will be placed over bright cyan, mint or lemon paper. No logos, brands, cute features, animals, hearts, sparkles, cherubs, religious clipart, captions, or photos. Make it a memorable collectible graphic piece a cool 15-year-old would actually put on their notebook.
ART DIRECTION: Sensitive, minimalist thin black ink life studies for a contemporary indie Seoul record sleeve. An artist's pocket diary, delicately economical lines like a 0.25mm black technical fineliner, a little fine cross hatching, broken observational contours, mostly transparent unfilled negative space and just a few flat white highlights. Make the darkest black lines decisive and readable, no wash or gradients. In EACH vignette only one short fluorescent yellow highlighter gesture. No other hues! A quiet, thoughtful, cinematic moment, natural grown adolescent proportions (7 heads, tiny heads, long legs, no faces). Absolutely NO TEXT or handwriting. No border or white sticker outline. Vary size and point of view.
TOP LEFT: Cinematic back view, two Korean teenage friends in loose school windbreakers and backpacks, seen at three quarter length, shoulder to shoulder looking OUT through the opening of a beautiful rustic stone arch doorway of a partly built small stone house. Different shapes of hewn stones fit together to form the arch, a few loose stones at its side. A couple of delicate twigs and distant rooftop beyond, lots of open air. One lemon swipe on the arch's keystone. Keep the two teenagers prominent, no faces.
TOP RIGHT: Intimate close-up. One open palm from a hoodie sleeve on the lower left carefully supports a rough flat triangular fieldstone; another hand in a distinct ribbed sleeve from upper right touches its top edge with fingertips. Single yellow brush under the stone. Natural relaxed anatomy.
MIDDLE LEFT: Open thin book with blank pages and ribbon draped over a chunky rough stone window sill. A tiny sprig of wild grass emerges between the stones. One yellow stroke on page. No lettering.
MIDDLE RIGHT: Breeze through a stone house's open arched window. Two loose sheets of blank white paper clipped to the sagging string across the window by wooden clothespins, paper edges flutter, distant low rooftops. Single yellow dash. No text.
BOTTOM LEFT: THREE figures, a slightly taller teacher in a long coat between two young teens with backpacks, seen from behind, leaning on a low loosely hewn stone parapet looking at the distant silhouette of an old stone house with an arched door. One lemon line. No faces.
BOTTOM RIGHT: Isolated close observational study of a single small elegant leafy branch growing upright between three irregular stacked flat fieldstones, side view with a narrow hatched shadow, one stroke of bright lemon highlighter across the middle stone. No background.
```
