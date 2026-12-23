// What the first frame turns into when a start takes a while (#835): the "T" drips, the drop is
// Blot, and he stamps the rest of the word, then paces on it until the app is ready. Every part
// is an element of its own, moved only by `transform`, `translate`, `scale` and `opacity`, so the
// browser can move it while it is busy reading the app's code. Units are CSS pixels, from the
// middle of the screen; the letters are from docs/canvas-editor/startup/letters.svg.

const LETTERS = {
	T: 'M12.5 0.1Q14 -7.5 15.6 -15Q17.2 -22.6 18.6 -30Q23.9 -56.3 27.2 -80.4Q25.7 -80.7 24 -80.8Q22.3 -80.9 20.8 -80.7Q17.5 -80.4 14.3 -81.6Q14.4 -82.7 14.4 -84Q14.4 -85.3 14.4 -86.7Q14.4 -88.2 14.4 -89.7Q14.4 -91.1 14.6 -92.5Q14.7 -94 14.7 -95.8Q14.7 -97.5 14.8 -99.3Q18.4 -99 22.1 -98.9Q25.7 -98.8 29.3 -98.8Q39.5 -98.8 48.9 -99.4Q58.3 -100.1 66.2 -101.1L64.6 -93.6L63.4 -87.1Q62.7 -83.5 62.1 -81.4Q60.6 -81 59.1 -80.7Q57.6 -80.4 56 -80.3Q54.5 -80.2 52.9 -79.9Q51.3 -79.6 49.8 -79.3Q47.7 -69.1 46.4 -61.6Q45.1 -54.1 44 -47.2Q43 -40.4 41.6 -32.2Q39.3 -18.2 37.4 -3.7Z',
	U: 'M76.1 2.5Q71.9 2.5 67.6 0.7Q63.3 -1.1 60.4 -4.9Q57.5 -8.6 57.5 -14.4V-15.5Q57.5 -16.2 57.6 -16.6Q58.1 -20.2 58.8 -26.1Q59.6 -31.9 60.7 -38.8Q61.8 -45.6 63 -52.4Q64.2 -59.2 65.1 -64.8Q67.2 -75.9 68.5 -82.7Q69.7 -89.5 70.5 -93.1Q71.2 -96.8 71.7 -98.6L94.5 -100.8Q92.7 -92.4 91.1 -84.8Q89.5 -77.3 88.2 -70.5L81.8 -39.8Q80.9 -36.3 80.5 -34Q80 -31.8 79.4 -28.4Q78.7 -25 78.7 -22.2Q78.7 -20 79.8 -18.5Q80.9 -17.1 82.6 -17.1Q85 -17.1 86.5 -18.9Q88 -20.7 89 -23.3Q90 -25.9 90.5 -28.6Q91.1 -31.3 91.5 -33Q92.9 -39.4 94.1 -45.4Q95.2 -51.5 96.6 -58.3Q97.9 -65 99.5 -73.9Q100.6 -80 101.8 -86.3Q103 -92.6 104.1 -99.2L125.2 -100.6L120.3 -73.8Q119.4 -68.7 118.2 -62.3Q117 -55.9 115.6 -49.4Q114.2 -42.9 113.1 -37Q111.9 -31.2 110.9 -27Q108.1 -15.7 102.3 -9.2Q96.5 -2.8 89.5 -0.1Q82.5 2.5 76.1 2.5Z',
	S: 'M138 0.3Q132.5 0.3 126.9 -2.7Q121.4 -5.7 116.3 -12.2L126.5 -32.3Q128.1 -29.7 131 -27.3Q134 -25 137.3 -23.6Q140.7 -22.2 143 -22.2Q146.6 -22.2 149.9 -24.4Q153.2 -26.6 153.2 -30.4Q153.2 -35.2 148.7 -39.3Q144.3 -43.3 138.7 -47.2Q133.3 -51 128.8 -56Q124.3 -60.9 124.3 -67.3Q124.3 -74.5 128.5 -80.7Q132.6 -86.8 139.3 -91.5Q145.9 -96.1 153.5 -98.7Q161.1 -101.2 167.9 -101.2Q172.7 -101.2 176.9 -99.7Q181 -98.1 183.5 -94.5Q186 -90.8 186 -84.7Q186 -83.8 186 -82.8Q185.9 -81.8 185.8 -80.9Q185.6 -79.9 185.4 -78.8Q185.2 -77.8 185.1 -76.7L164.9 -70.9Q165.2 -72 165.4 -73.1Q165.6 -74.2 165.6 -75.3Q165.6 -79.5 164.2 -81.3Q162.7 -83.2 160.4 -83.2Q159.1 -83.2 156.8 -81.9Q154.4 -80.6 152.5 -78.3Q150.7 -76 150.7 -73.2Q150.7 -68.7 154.5 -65.7Q158.3 -62.7 163.3 -59.6Q165.6 -58.3 168.6 -55.3Q171.5 -52.3 173.6 -47.2Q175.8 -42.2 175.8 -34.3Q175.8 -24 170.7 -16.2Q165.6 -8.5 157 -4.1Q148.4 0.3 138 0.3Z',
	C: 'M202.2 0.3Q193.5 0.3 187.9 -7.9Q182.4 -16.1 182.4 -30.4Q182.4 -43.4 186 -56.1Q189.6 -68.8 196.1 -78.9Q202.6 -89 211.6 -95.2Q220.5 -101.4 231.3 -101.4Q238.1 -101.4 243 -96.1Q247.8 -90.8 247.8 -82V-80.3Q247.8 -79.8 247.8 -79.3Q247.8 -78.9 247.7 -78.4L229.5 -73.5Q227.9 -77 225.6 -77Q222.3 -77 218.6 -71.6Q215 -66.2 211.6 -58.7Q209.4 -53.7 207.7 -48.4Q205.9 -43.1 205 -38.6Q204 -34 204 -31.1Q204 -26.8 205.3 -24.8Q206.2 -23 208.3 -23Q210.4 -23 212.9 -25Q215.4 -27 217.5 -30.1Q219.7 -33.1 220.4 -36.2L236.2 -29.8Q229.4 -14.3 220 -7Q210.7 0.3 202.2 0.3Z',
	H: 'M238.6 0.3Q240.4 -9.3 242.2 -18.7Q243.9 -28 245.7 -37.3Q247.6 -48.8 249.4 -58.9Q251.1 -69.1 252.8 -79.1Q254.6 -89 256.2 -100L278.7 -101.5Q276.4 -91.8 274.1 -81.3Q271.8 -70.7 269.8 -60.7L283.6 -62.3Q284.5 -67.1 285.4 -71.9Q286.3 -76.7 287 -81.4Q287.7 -86 288.8 -90.8Q289.8 -95.6 291.1 -100.4Q296 -101.2 301.2 -101.7Q306.3 -102.2 309.8 -102.4Q313.2 -102.6 313.2 -102.6Q311.4 -97.1 309.6 -89.6Q307.8 -82.1 306.2 -73.8Q304.5 -65.5 303 -57.2Q301.5 -49 300.2 -41.9Q298.7 -33 297.3 -24.1Q295.9 -15.1 294.5 -5.8L272.9 -3.3Q273.9 -7.5 274.6 -11.6Q275.4 -15.7 276.1 -19.6Q277.5 -26.2 278.9 -33.4Q280.4 -40.6 281.2 -45.8L267.8 -44.5Q267.2 -41.9 266.7 -38.8Q266.2 -35.8 265.5 -32.3Q264.8 -28.8 264.2 -25.6Q263.6 -22.3 263 -19.1Q262.3 -15.4 261.5 -11.7Q260.7 -7.9 260 -4.2Z',
} as const;

const BLOT_BODY = 'M4-92C6-66 58-44 58 4C58 42 32 60 0 60C-32 60-58 42-58 4C-58-36-6-52 4-92Z';

const letters = Object.entries(LETTERS)
	.map(([name, path]) => `<svg class="l" data-letter="${name}"><path d="${path}"/></svg>`)
	.join('');

/** The picture: decoration, so hidden from screen readers. */
export const SCENE = `<div class="stage" aria-hidden="true">${letters}<div class="go"><div class="hop"><svg data-blot><g transform="scale(.5)translate(0 -76)"><path d="${BLOT_BODY}"/><path class="lit" d="M-42-8Q-38-28-22-36"/><g class="face"><path class="limb" d="M-18 52v20h-12M18 52v20h12M-54-6Q-78-14-84-38M54-6Q78-14 84-38"/><g class="eye"><ellipse cx="-17" rx="12" ry="15"/><ellipse cx="17" rx="12" ry="15"/></g><circle cx="-13" cy="3" r="6"/><circle cx="21" cy="3" r="6"/><path class="lit" d="M-10 26q10 10 20 0"/></g></g></svg></div></div></div>`;

/** When each letter is stamped, in seconds, and when Blot lands on it again while he paces. */
const STAMPS = { U: 1.375, S: 1.75, C: 2.125, H: 2.5 } as const;
/** One round on the word: from H to T and back, eight hops. */
const ROUND = 3;

const stamped = Object.entries(STAMPS)
	.map(
		([name, at]) =>
			`[data-letter=${name}]{animation:startup-stamp .12s ${at}s both,startup-give ${ROUND}s ${2.5 + ROUND - (2.5 - at)}s infinite,startup-give-back ${ROUND}s ${2.5 + (2.5 - at)}s infinite}`,
	)
	.join('\n');

/** The still "T", as big as the icon's and in the middle, is the scene with no animation. */
export const SCENE_STYLE = `.stage{position:absolute;left:50%;top:calc(50% - var(--startup-up,0px)/2)}
.stage svg{position:absolute;left:0;top:0;width:1px;max-width:none;height:1px;overflow:visible;transform-origin:0 0;fill:currentColor}
.stage .l{left:-162.85px;top:50.5px;opacity:0}
.stage [data-letter=T]{opacity:1;transform:translate(113.66px,12.63px) scale(1.25)}
.go,.hop{position:absolute}
.go{opacity:0}
.face{opacity:0}
.limb,.lit{fill:none;stroke-linecap:round;stroke-linejoin:round}
.limb{stroke:currentColor;stroke-width:7}
.lit{stroke:var(--ground);stroke-width:5}
.eye{fill:var(--ground)}
#startup::before{content:"";position:absolute;inset:0;opacity:0;background:radial-gradient(currentColor 2px,transparent 2.5px) 50% 50%/13px 13px;mask:radial-gradient(circle,transparent 9rem,#000 40rem)}
@media (prefers-reduced-motion:no-preference){
#startup::before{animation:startup-dots .5s 1s both}
.go{animation:startup-go 2.25s .25s both,startup-pace ${ROUND}s 2.5s linear infinite}
.hop{animation:startup-hop .1875s 1s ease-out infinite alternate}
.stage [data-blot]{animation:startup-land .25s .75s}
.face{animation:startup-show .05s .75s both}
.stage [data-letter=T]{animation:startup-slide .25s .75s both,startup-give ${ROUND}s 4s infinite}
${stamped.replaceAll('[data', '.stage [data')}
}
@keyframes startup-dots{to{opacity:.2}}
@keyframes startup-show{to{opacity:1}}
@keyframes startup-slide{to{transform:none}}
@keyframes startup-stamp{from{opacity:0;scale:1.15}to{opacity:1;scale:1}}
@keyframes startup-give{0%{translate:0 5px}5%,100%{translate:0 0}}
@keyframes startup-give-back{0%{transform:translateY(5px)}5%,100%{transform:none}}
@keyframes startup-land{0%{transform:scale(1.25,.7)}100%{transform:none}}
@keyframes startup-hop{to{transform:translateY(-34px)}}
@keyframes startup-go{
0%{opacity:1;transform:translate(-18px,66px) scale(0)}
11.1%{transform:translate(-14px,102px) scale(.6);animation-timing-function:ease-in}
22.2%,33.3%{transform:translate(0,150px);animation-timing-function:linear}
50%{transform:translate(-72px,-50px);animation-timing-function:linear}
66.7%{transform:translate(-12px,-50px);animation-timing-function:linear}
83.3%{transform:translate(52px,-50px);animation-timing-function:linear}
100%{opacity:1;transform:translate(112px,-50px)}}
@keyframes startup-pace{
0%,100%{opacity:1;transform:translate(112px,-50px)}
12.5%,87.5%{transform:translate(52px,-50px)}
25%,75%{transform:translate(-12px,-50px)}
37.5%,62.5%{transform:translate(-72px,-50px)}
50%{opacity:1;transform:translate(-124px,-50px)}}`;
