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

## 기도 · 안내 · 함께 나누는 소식

선택한 시안의 WebP 세 장(`prayer-c.webp`, `service-a.webp`, `welcome-b.webp`)을 이 순서로 내장 `image_gen`에 넣고 `transparent_background=true`로 한 번 편집했다. 기도 장면은 계단 안쪽을 흰색으로 채우고, 안내와 환영 장면은 돌길과 가방, 의자 다리가 모두 보이도록 다시 그렸다. 원본은 1254×1254 투명 PNG다. 각 줄에서 한 장면씩 골라 왼쪽 위 기준으로 잘랐다.

|파일|장면|위치|x, y, 폭, 높이|큰 판 · 작은 판|
|---|---|---|---|---|
|prayer|돌계단에 나란히 앉아 기도하는 두 친구|위 왼쪽|16, 6, 600, 428|560×400 · 360×257|
|guide|굽은 돌길을 가리키는 나무 이정표|가운데 오른쪽|646, 444, 598, 390|560×366 · 360×235|
|welcome|가방 옆 빈 의자를 새 친구에게 내주는 손|아래 오른쪽|640, 828, 608, 426|560×393 · 360×253|

위와 같은 `cwebp` 명령으로 각 판을 원본에서 바로 내보냈다. 큰 판의 폭과 높이는 `InkArt`의 이미지 크기 속성에도 쓴다.

### 추가 원화의 실제 생성 입력

```text
Use case: illustration-story. Deliver one production-ready TRANSPARENT sprite atlas for the same Korean middle school youth zine, square large canvas, TWO equal columns x THREE equal rows, exactly SIX separate isolated full-color landscape spot illustrations arranged on a regular invisible 2-by-3 grid. Each illustration has an irregular silhouette, a ~3:2 landscape aspect, its subject centered precisely in its own cell, generous true transparent air gap on ALL sides, never touching other images or outer edges. No tile backgrounds, frames, boxes, borders, gridlines, labels, watermarks or shadows around the illustrations. It's important that no parts cross the center guides. Transparent background will be placed over bright cyan, mint or lemon paper. No logos, brands, cute features, animals, hearts, sparkles, cherubs, religious clipart, captions, or photos. Make it a memorable collectible graphic piece a cool 15-year-old would actually put on their notebook.
ART DIRECTION: Sensitive, minimalist thin black ink life studies for a contemporary indie Seoul record sleeve. An artist's pocket diary, delicately economical lines like a 0.25mm black technical fineliner, a little fine cross hatching, broken observational contours, mostly transparent unfilled negative space and just a few flat white highlights. Make the darkest black lines decisive and readable, no wash or gradients. In EACH vignette only one short fluorescent yellow highlighter gesture. No other hues! A quiet, thoughtful, cinematic moment, natural grown adolescent proportions (7 heads, tiny heads, long legs, no faces). Absolutely NO TEXT or handwriting. No border or white sticker outline. Vary size and point of view.
The three provided drawings are the exact approved compositions to finish. Make two closely matching production variants per scene. Keep the three original designs, scale, clothing, viewpoints, proportions, gestures and restrained ink texture. Correct the silhouette and opacity. Isolate each complete drawing with a generous ring of clear alpha on all four sides. Each silhouette ends naturally in ink, no hard-edged crops or fades. Enclose all stone contours with fine decisive ink. The INSIDE of every stone, chair and garment is SOLID OPAQUE white carrying fine pen marks right up to its edge. Only the space OUTSIDE objects and open gaps between them are truly transparent. No transparent grey shading, blurry halos, mist, soft fades, extra symbols, writing, background, horizon, ground lines, padlocks, cross ornaments or devotional icons.
TOP LEFT: Finish source 1 exactly. A quiet high back view of two older Korean school friends sitting separately but side by side, both bowing their heads in prayer on two short steps of interlocking rough white stone blocks. Boy with short hair in loose light T-shirt on left, girl with tied ponytail and loose jacket on right. Elbows on bent knees, both faces entirely hidden, natural long legs and plain sneakers. Complete the full visible stair assembly with definite irregular end stones and a fine outlined staggered bottom, white interiors, delicate sharp hatching. One short yellow swipe on the front step only.
TOP RIGHT: Same source 1 and same quiet moment with the two seated teens a little closer together. Back view of their bowed heads. Every edge of the two short steps made from uneven interlocking stone blocks is clearly inked and the irregular stone faces are opaque white. No face visible. A single short highlighter stripe on the front step.
MIDDLE LEFT: Finish source 2. One weathered wooden arrow pointing right on its short wooden post, a few fine grasses at its foot, a bending path of interlocking irregular white paving stones, an isolated short fragment of rough stone wall to the right. Let the last stones taper down naturally, the left and right ends and all paving stones are fully drawn inside the frame. One simple luminous yellow swipe along the blank wood. No letters.
MIDDLE RIGHT: Same source 2, keep the composition, a right pointing blank wooden arrow to the left of a gently curving path. Introduce a little more open air between the short irregular wall fragment and the upright signpost. Uneven final flagstone in the foreground with its complete perimeter clearly inked. One short lemon brush on the arrow, no letters.
BOTTOM LEFT: Finish source 3, pull the camera BACK enough to show the entire two school chairs, the ENTIRE loose backpack on the left chair, and the welcoming hand in a short gathered cuff pulling the empty right chair out. Make the whole pair large and readable. Include ALL slim metal legs, feet, seats, and backs of the chairs inside the cell with air below and at both sides. One hand resting naturally on the top rail, its short sleeve at upper right ends inside the drawing along an irregular loose rippling hem. A small cluster of two hewn stones behind the feet. One yellow highlighter dash on the empty chair's back, no other marks.
BOTTOM RIGHT: Same source 3, an empty school chair slightly in front of a matching chair with a whole unbranded backpack hung on it to its left. A friend's hand from above right lightly grasps the top rail of the empty chair as an invitation. All four sides of the vignette finish freely without clipping into the surrounding space. The hand's short bit of sleeve ends naturally in curved broken ink folds. Complete all fine tubular chair legs from seat to feet. A few adjoining fieldstones low behind. A single short fluorescent yellow stroke on the empty backrest.
```
