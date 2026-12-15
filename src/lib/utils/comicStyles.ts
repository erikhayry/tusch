import {
	PresetStyleEnum,
	type ComicStyleDescription,
	type PresetComicStyle,
} from '#lib/types/index.ts';
export const ANIME_STYLE: ComicStyleDescription = {
	id: 'anime',
	linework:
		'STRICT REQUIREMENT: ultra-sharp 1px ink vector outlines, uniform micro-linework, no sketchiness, no heavy brush weights',
	coloringStyle:
		'STRICT REQUIREMENT: 2-tone crisp cel shading, flat solid fill base, hard-edged shadow boundaries, zero blur gradients',
	shadingAndLighting:
		'STRICT REQUIREMENT: rim lighting on hair, high-contrast ambient key light, hard specular white highlights',
	palette: ['saturated primary colors', 'vibrant pastels', 'clean white'],
	masterStylePrompt:
		'STYLE LOCK: Modern Japanese TV anime production key visual, Kyoto Animation aesthetic, precise ultra-sharp 1px ink linework, 2-tone crisp cel-shading with hard shadow edges, clean solid color fills, hair rim lighting, vivid animation color palette, pristine digital anime art, absolute zero realistic photorealism, absolute zero oil paint texture',
};

export const CLASSIC_MARVEL_STYLE: ComicStyleDescription = {
	id: 'classic-marvel',
	linework:
		'STRICT REQUIREMENT: heavy black ink lineart, Jack Kirby bold contour lines, intense feathering and muscular cross-hatching',
	coloringStyle:
		'STRICT REQUIREMENT: 1960s 4-color CMYK process print, authentic visible Ben-Day halftone dot pattern, aged yellowed newsprint paper background',
	shadingAndLighting:
		'STRICT REQUIREMENT: extreme high-contrast chiaroscuro, heavy black ink shadow blocks, dramatic spot blacks',
	palette: [
		'vintage cyan',
		'vintage magenta',
		'vintage yellow',
		'rich spot black',
		'aged yellow paper tone',
	],
	masterStylePrompt:
		'STYLE LOCK: 1960s Silver Age American comic book panel art, Jack Kirby and Steve Ditko vintage art style, heavy dynamic black ink line work, visible micro Ben-Day halftone dot screen printing texture, aged yellowed comic paper background, 4-color CMYK process color printing, deep spot black shadows, absolute zero smooth digital gradients, absolute zero 3D render effects',
};

export const FRANCO_BELGIAN_STYLE: ComicStyleDescription = {
	id: 'franco-belgian',
	linework:
		'STRICT REQUIREMENT: Ligne claire (clear line) style, 100% uniform unvaried line weight, razor-sharp clean ink outlines for foreground and background equally',
	coloringStyle:
		'STRICT REQUIREMENT: completely flat matte color fills, zero shading, zero color gradients, zero texture noise',
	shadingAndLighting:
		'STRICT REQUIREMENT: flat ambient overhead daylight, zero heavy black shadows, depth achieved strictly through geometric perspective and line overlap',
	palette: ['warm earth tones', 'muted primary blue', 'faded olive green', 'soft beige'],
	masterStylePrompt:
		'STYLE LOCK: Franco-Belgian bande dessinée style, strict Ligne Claire art style, Hergé Tintin aesthetic, completely uniform unvaried ink outline width across all objects, flat matte solid color fills, zero shading, zero shadows, zero gradients, crisp architectural background detail, maximum graphic legibility, absolute zero digital painterly effects',
};

// The prompts describe technique only (line, colour, shading, palette). They name no living
// artist, studio or brand, so the prompt stays about how the image looks.
export const MANGA_STYLE: ComicStyleDescription = {
	id: 'manga',
	linework:
		'STRICT REQUIREMENT: clean black ink lines with varied line weight, crisp contours, expressive hatching',
	coloringStyle:
		'STRICT REQUIREMENT: pure black and white, no colour, screentone dot patterns for mid-tones, speed lines for motion',
	shadingAndLighting:
		'STRICT REQUIREMENT: high-contrast solid black shadow masses, white highlights, shading built from screentone dots',
	palette: ['monochrome black and white', 'grey screentone'],
	masterStylePrompt:
		'STYLE LOCK: Japanese manga page art, black and white ink drawing, screentone dot shading, speed lines for motion, bold expressive linework, high-contrast solid black masses, absolute zero colour, absolute zero photorealism, absolute zero 3D render effects',
};

export const NOIR_STYLE: ComicStyleDescription = {
	id: 'noir',
	linework:
		'STRICT REQUIREMENT: hand-drawn brush and ink linework with thick, uneven strokes, visible outlines around every figure and object, dry-brush texture and bold simplified silhouettes',
	coloringStyle:
		'STRICT REQUIREMENT: black ink on white paper with at most two flat grey wash tones, large areas of solid black, no colour, no smooth photographic tonal range',
	shadingAndLighting:
		'STRICT REQUIREMENT: one hard light source, shadows drawn as solid black shapes with hard edges and rough hatching, venetian blind light stripes, long cast shadows',
	palette: ['solid black', 'paper white', 'two flat greys'],
	masterStylePrompt:
		'STYLE LOCK: hand-inked film noir graphic novel panel, 2D drawing, brush and ink on paper, thick expressive outlines, flat solid black shadow shapes, dry-brush hatching, stark white highlights, hard single key light, venetian blind light stripes, absolute zero colour, absolute zero photorealism, absolute zero photography, absolute zero 3D render effects',
};

export const NEWSPAPER_STRIP_STYLE: ComicStyleDescription = {
	id: 'newspaper-strip',
	linework:
		'STRICT REQUIREMENT: simple uniform clean lines, minimal detail, clear readable silhouettes',
	coloringStyle:
		'STRICT REQUIREMENT: bright flat colour fills, no gradients, limited palette of four to six colours',
	shadingAndLighting: 'STRICT REQUIREMENT: no shading, no shadows, even flat lighting',
	palette: ['bright flat primary colours', 'newsprint off-white', 'simple black outlines'],
	masterStylePrompt:
		'STYLE LOCK: mid-century newspaper comic strip panel, simple clean ink lines, bright flat colour fills, limited palette, no shading, no gradients, slightly off-white newsprint background, absolute zero painterly texture, absolute zero photorealism',
};

export const WATERCOLOUR_STYLE: ComicStyleDescription = {
	id: 'watercolour',
	linework:
		'STRICT REQUIREMENT: soft pencil linework visible under the paint, loose sketchy contours, no hard ink outlines',
	coloringStyle:
		'STRICT REQUIREMENT: transparent watercolour washes, soft bleeding edges, paper grain showing through, pale tones',
	shadingAndLighting:
		'STRICT REQUIREMENT: soft diffuse light, gentle layered washes for depth, no harsh shadows',
	palette: ['pale washes', 'soft pastel tones', 'warm cream paper'],
	masterStylePrompt:
		'STYLE LOCK: children picture book illustration, watercolour washes on cold-press paper, soft bleeding edges, visible pencil underdrawing, pale transparent colour, paper grain texture, gentle diffuse light, absolute zero hard outlines, absolute zero digital airbrush',
};

export const WEBTOON_STYLE: ComicStyleDescription = {
	id: 'webtoon',
	linework:
		'STRICT REQUIREMENT: clearly visible thin dark digital outlines around every figure, face feature and object, smooth even line weight, simplified drawn details',
	coloringStyle:
		'STRICT REQUIREMENT: flat digital colour fills with one soft-edged shadow tone, smooth untextured skin, no painted or photographic surface detail',
	shadingAndLighting:
		'STRICT REQUIREMENT: simple soft cel shading, gentle glow highlights on hair and eyes, bright even lighting, backgrounds drawn with the same outlines and flat colours',
	palette: ['vivid flat colours', 'soft pastel accents', 'clean white'],
	masterStylePrompt:
		'STYLE LOCK: Korean webtoon comic panel, 2D hand-drawn digital illustration, clear clean outlines, flat colour fills with soft cel shading, stylised drawn faces with large expressive eyes and a simple nose, bright clean palette, absolute zero photorealism, absolute zero photography, absolute zero 3D render effects, absolute zero skin texture, absolute zero depth of field blur',
};

export const POP_ART_STYLE: ComicStyleDescription = {
	id: 'pop-art',
	linework:
		'STRICT REQUIREMENT: thick uniform black outlines, bold graphic contours, no sketch lines',
	coloringStyle:
		'STRICT REQUIREMENT: flat saturated colour blocks, large regular halftone dot pattern, loud contrasting colours',
	shadingAndLighting:
		'STRICT REQUIREMENT: no gradients, shading shown only by large dot patterns and flat colour blocks',
	palette: ['saturated primary red, yellow and blue', 'hot pink', 'black and white'],
	masterStylePrompt:
		'STYLE LOCK: 1960s pop art painting style, thick black graphic outlines, flat saturated colour blocks, large regular Ben-Day dot pattern, loud primary palette, bold graphic composition, absolute zero painterly brushstrokes, absolute zero smooth gradients',
};

export const UKIYO_E_STYLE: ComicStyleDescription = {
	id: 'ukiyo-e',
	linework:
		'STRICT REQUIREMENT: bold even black key lines with calligraphic brush-like contours, no sketching',
	coloringStyle:
		'STRICT REQUIREMENT: flat opaque colour areas, no gradients except soft bokashi shading in sky or water backgrounds',
	shadingAndLighting:
		'STRICT REQUIREMENT: no cast shadows, flat even lighting, depth shown only by layered flat planes',
	palette: ['indigo blue', 'vermilion red', 'muted ochre', 'soft green', 'paper cream'],
	masterStylePrompt:
		'STYLE LOCK: Japanese woodblock print style, bold calligraphic black key lines, flat opaque colour areas, layered flat planes, traditional woodblock paper texture, limited palette of indigo, vermilion and ochre, absolute zero 3D shading, absolute zero photorealism',
};

// The nine added styles: three black and white, six in colour. Like the ones above, the prompts
// describe technique only; no artist, studio or brand name appears in them.
export const PENCIL_SKETCH_STYLE: ComicStyleDescription = {
	id: 'pencil-sketch',
	linework:
		'STRICT REQUIREMENT: graphite pencil linework, light varied line pressure, visible hand-drawn construction strokes',
	coloringStyle:
		'STRICT REQUIREMENT: pure greyscale graphite, no colour, soft tonal hatching built from pencil strokes',
	shadingAndLighting:
		'STRICT REQUIREMENT: smudged graphite shading, soft tonal gradations made by rubbing the pencil, no hard black shadow masses',
	palette: ['graphite grey', 'paper white', 'charcoal black'],
	masterStylePrompt:
		'STYLE LOCK: hand-drawn graphite pencil sketch on drawing paper, black and white only, loose pencil linework, smudged tonal shading, visible paper grain, absolute zero colour, absolute zero ink outlines, absolute zero digital painting, absolute zero 3D render effects',
};

export const LINOCUT_STYLE: ComicStyleDescription = {
	id: 'linocut',
	linework:
		'STRICT REQUIREMENT: carved relief lines with bold uneven gouge marks, no fine pen lines, edges shown as clean carved cuts',
	coloringStyle:
		'STRICT REQUIREMENT: pure black ink on white paper, no colour, flat solid black areas with white carved-out shapes',
	shadingAndLighting:
		'STRICT REQUIREMENT: shading made only of parallel gouge strokes or solid black, no gradients, no soft shadows',
	palette: ['solid black', 'paper white'],
	masterStylePrompt:
		'STYLE LOCK: black and white linocut relief print, bold carved gouge marks, solid black masses, white carved-out highlights, uneven printed ink texture, absolute zero colour, absolute zero smooth gradients, absolute zero photorealism, absolute zero 3D render effects',
};

export const ENGRAVING_STYLE: ComicStyleDescription = {
	id: 'engraving',
	linework:
		'STRICT REQUIREMENT: fine precise engraved lines of even weight, dense parallel hatching and cross-hatching, stippled dots in the lightest areas',
	coloringStyle:
		'STRICT REQUIREMENT: pure black lines on white paper, no colour, tone built only from line density and stippling',
	shadingAndLighting:
		'STRICT REQUIREMENT: shadows made by denser cross-hatching, highlights left as bare paper, no smooth gradients',
	palette: ['ink black', 'paper white'],
	masterStylePrompt:
		'STYLE LOCK: black and white copperplate engraving, fine parallel hatching and cross-hatching, stippled dots for light tones, dense line shadows, bare paper highlights, absolute zero colour, absolute zero smooth gradients, absolute zero photorealism, absolute zero 3D render effects',
};

export const PIXEL_ART_STYLE: ComicStyleDescription = {
	id: 'pixel-art',
	// The model draws at full image size, where a "pixel" is invisible; naming a coarse
	// art resolution makes each pixel a block you can see even on a small card (#611).
	linework:
		'STRICT REQUIREMENT: the whole image is drawn at a very low resolution of about 160 × 100 pixels and scaled up without smoothing, so every pixel is a large hard-edged square block clearly visible to the eye; outlines one block wide, staircase steps on every diagonal and curve, no anti-aliasing',
	coloringStyle:
		'STRICT REQUIREMENT: at most 16 flat colours in the whole image, each area one solid colour, no gradients, no dithering noise beyond simple checker patterns',
	shadingAndLighting:
		'STRICT REQUIREMENT: shading done with one darker palette colour per area, hard block-stepped shadow edges, no soft lighting',
	palette: ['bright cyan', 'warm red', 'deep navy', 'sunny yellow', 'pale cream'],
	masterStylePrompt:
		'STYLE LOCK: 16-bit video game screen, low-resolution pixel art of about 160 × 100 pixels scaled up, every pixel a large visible square block, chunky simplified shapes and faces with very little detail, limited palette of flat colours, staircase-stepped edges, absolute zero anti-aliasing, absolute zero smooth lines, absolute zero smooth gradients, absolute zero fine detail, absolute zero photorealism, absolute zero 3D render effects',
};

export const ART_NOUVEAU_STYLE: ComicStyleDescription = {
	id: 'art-nouveau',
	linework:
		'STRICT REQUIREMENT: flowing sinuous organic lines, whiplash curves, fine contour lines around every figure and plant',
	coloringStyle:
		'STRICT REQUIREMENT: soft muted colours, flat tints with gentle tonal variation, decorative ornamental borders',
	shadingAndLighting:
		'STRICT REQUIREMENT: soft even light, shading shown by flat tonal planes, no harsh shadows',
	palette: ['soft cream', 'muted sage green', 'dusty rose', 'ochre gold', 'pale blue'],
	masterStylePrompt:
		'STYLE LOCK: decorative art nouveau illustration, flowing whiplash contour lines, organic botanical ornament, decorative framing borders, soft muted colour tints, flat tonal planes, absolute zero harsh shadows, absolute zero photorealism, absolute zero 3D render effects',
};

export const RISOGRAPH_STYLE: ComicStyleDescription = {
	id: 'risograph',
	linework:
		'STRICT REQUIREMENT: bold simple shapes and clean outlines printed in one ink, slight misregistration offset between the two inks',
	coloringStyle:
		'STRICT REQUIREMENT: exactly two overprinted flat inks, no third colour, visible grainy ink texture in every fill',
	shadingAndLighting:
		'STRICT REQUIREMENT: shading made by overprinting the two inks as flat tones and grain, no gradients, no soft shadows',
	palette: ['fluorescent pink', 'bright blue', 'paper off-white'],
	masterStylePrompt:
		'STYLE LOCK: two-ink duplicator print, grainy overprinted flat colour fills, slight off-register offset between the two inks, speckled ink texture, paper off-white background, absolute zero third colour, absolute zero smooth gradients, absolute zero photorealism, absolute zero 3D render effects',
};

export const CRAYON_STYLE: ComicStyleDescription = {
	id: 'crayon',
	linework:
		'STRICT REQUIREMENT: wobbly childlike wax crayon outlines, waxy uneven line edges, simple naive drawing',
	coloringStyle:
		'STRICT REQUIREMENT: bright wax crayon colour, visible crayon strokes and paper tooth, flat colour with streaky texture',
	shadingAndLighting:
		'STRICT REQUIREMENT: shading made by layered crayon strokes in a darker shade, no soft gradients, no realistic lighting',
	palette: ['bright red', 'sunny yellow', 'sky blue', 'leaf green', 'purple'],
	masterStylePrompt:
		'STYLE LOCK: childlike wax crayon drawing, wobbly crayon outlines, visible waxy stroke texture and paper tooth, bright primary colours, naive simple shapes, absolute zero photorealism, absolute zero smooth gradients, absolute zero digital airbrush, absolute zero 3D render effects',
};

export const GRAFFITI_STYLE: ComicStyleDescription = {
	id: 'graffiti',
	linework:
		'STRICT REQUIREMENT: bold spray-painted outlines with drips and overspray, thick lettering-style strokes, sharp stencil-like edges',
	coloringStyle:
		'STRICT REQUIREMENT: loud saturated spray-paint colours, flat fills with spray-can speckle, high-contrast colour pairings',
	shadingAndLighting:
		'STRICT REQUIREMENT: hard-edged shadow shapes in a single dark tone, spray highlights in a lighter tone, no soft gradients',
	palette: ['hot magenta', 'electric yellow', 'cyan', 'lime green', 'black'],
	masterStylePrompt:
		'STYLE LOCK: graffiti mural painted on a street wall, spray paint outlines with drips and overspray, loud saturated colours, bold lettering-style strokes, hard-edged shadow shapes, visible brick and concrete wall texture, absolute zero photorealism, absolute zero smooth gradients, absolute zero 3D render effects',
};

export const STAINED_GLASS_STYLE: ComicStyleDescription = {
	id: 'stained-glass',
	linework:
		'STRICT REQUIREMENT: thick dark lead lines outlining every shape, straight and curved segments, no sketch lines',
	coloringStyle:
		'STRICT REQUIREMENT: glowing flat colour panes of translucent glass, one colour per pane, no painted detail beyond the lead lines',
	shadingAndLighting:
		'STRICT REQUIREMENT: backlit glow, lighter colour in the centre of each pane, no cast shadows on the panes',
	palette: ['ruby red', 'cobalt blue', 'emerald green', 'amber yellow', 'deep purple'],
	masterStylePrompt:
		'STYLE LOCK: stained glass window panel, glowing translucent coloured glass panes, thick dark lead lines between every shape, backlit glow, flat colour per pane, absolute zero photorealism, absolute zero smooth gradients, absolute zero 3D render effects, absolute zero paper texture',
};

export const STYLES: Record<PresetComicStyle, ComicStyleDescription> = {
	[PresetStyleEnum.enum.anime]: ANIME_STYLE,
	[PresetStyleEnum.enum['classic-marvel']]: CLASSIC_MARVEL_STYLE,
	[PresetStyleEnum.enum['franco-belgian']]: FRANCO_BELGIAN_STYLE,
	[PresetStyleEnum.enum.manga]: MANGA_STYLE,
	[PresetStyleEnum.enum.noir]: NOIR_STYLE,
	[PresetStyleEnum.enum['newspaper-strip']]: NEWSPAPER_STRIP_STYLE,
	[PresetStyleEnum.enum.watercolour]: WATERCOLOUR_STYLE,
	[PresetStyleEnum.enum.webtoon]: WEBTOON_STYLE,
	[PresetStyleEnum.enum['pop-art']]: POP_ART_STYLE,
	[PresetStyleEnum.enum['ukiyo-e']]: UKIYO_E_STYLE,
	[PresetStyleEnum.enum['pencil-sketch']]: PENCIL_SKETCH_STYLE,
	[PresetStyleEnum.enum.linocut]: LINOCUT_STYLE,
	[PresetStyleEnum.enum.engraving]: ENGRAVING_STYLE,
	[PresetStyleEnum.enum['pixel-art']]: PIXEL_ART_STYLE,
	[PresetStyleEnum.enum['art-nouveau']]: ART_NOUVEAU_STYLE,
	[PresetStyleEnum.enum.risograph]: RISOGRAPH_STYLE,
	[PresetStyleEnum.enum.crayon]: CRAYON_STYLE,
	[PresetStyleEnum.enum.graffiti]: GRAFFITI_STYLE,
	[PresetStyleEnum.enum['stained-glass']]: STAINED_GLASS_STYLE,
};
