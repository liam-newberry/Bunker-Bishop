// The bots' faces, drawn for this app. Each is 48 x 48, background first.
const eyes = (y = 25, gap = 7, r = 1.9, color = '#2b211c') =>
  `<circle cx="${24 - gap}" cy="${y}" r="${r}" fill="${color}"/><circle cx="${24 + gap}" cy="${y}" r="${r}" fill="${color}"/>`
const line = (d: string, color = '#2b211c', width = 1.8) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const shape = (d: string, color: string) => `<path d="${d}" fill="${color}"/>`
const dot = (cx: number, cy: number, r: number, color: string) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`
const back = (color: string) => `<rect width="48" height="48" fill="${color}"/>`
const head = (color: string, rx = 12.5, ry = 13.5, cy = 26) => `<ellipse cx="24" cy="${cy}" rx="${rx}" ry="${ry}" fill="${color}"/>`
const shoulders = (color: string) => shape('M6 48c1-8 8-11 18-11s17 3 18 11z', color)

export const FACES: Record<string, string> = {
  // A cap, freckles and a missing tooth.
  Pip: back('#8fd0f0') + shoulders('#f2b632') + dot(11.5, 27, 3, '#f0bd97') + dot(36.5, 27, 3, '#f0bd97') + head('#f7cda9')
    + shape('M11 22c0-9 6-13 13-13s13 4 13 13z', '#e2483d') + shape('M23 19h19c1 0 1 4-1 4H23z', '#b8342b') + dot(24, 9, 1.8, '#b8342b')
    + eyes(27, 5.5) + dot(15.5, 31, .8, '#d9925f') + dot(18, 32, .8, '#d9925f') + dot(32.5, 31, .8, '#d9925f') + dot(30, 32, .8, '#d9925f')
    + shape('M19 33h10q-5 6-10 0z', '#8c2f2a') + shape('M22 33h2v2h-2z', '#fff'),
  // Floppy ears and a tongue.
  Biscuit: back('#9ad29a') + shape('M12 14c-8 0-9 14-6 21 5 2 9-6 9-14z', '#8a5a34') + shape('M36 14c8 0 9 14 6 21-5 2-9-6-9-14z', '#8a5a34')
    + head('#d99c5d', 13, 15, 25) + shape('M24 11c-4 4-3 12-3 15h6c0-3 1-11-3-15z', '#fbeedd') + `<ellipse cx="24" cy="32" rx="8" ry="6.5" fill="#fbeedd"/>`
    + shape('M21.5 34h5v5q-2.5 3-5 0z', '#ef7f8e') + eyes(23, 6.5, 2.2) + shape('M20.5 27.500h7q-1 4-3.5 4t-3.5-4z', '#2b211c') + line('M24 31v2.500M19 33.500q3 2 5 0q2 2 5 0', '#2b211c', 1.5),
  // White bun and round glasses.
  Rosie: back('#f3b9c6') + shoulders('#7b5ea7') + dot(24, 7.5, 5.5, '#eceae6') + head('#eceae6', 15, 14.5, 22) + head('#f1c5a5', 11.5, 12.5, 27.5)
    + shape('M12.5 25c1-8 6-11 11.5-11s10.5 3 11.5 11c-4-5-8-6-11.5-6s-7.5 1-11.5 6z', '#eceae6') + dot(16.5, 32, 2.2, '#eda08f') + dot(31.5, 32, 2.2, '#eda08f')
    + eyes(27.5, 5.5, 1.5) + `<g fill="none" stroke="#8b5a2b" stroke-width="1.4"><circle cx="18.5" cy="27.5" r="4.2"/><circle cx="29.5" cy="27.5" r="4.2"/><path d="M22.7 27h2.6"/></g>` + line('M20 34.500q4 3 8 0'),
  // A two-colored hat with bells.
  Ziggy: back('#5b3f9c') + shoulders('#f2b632') + head('#f3cfae', 11.5, 12.5, 28)
    + shape('M24 21V9C16 6 7 11 5 23c4-3 6-1 7.5 3C15 22 19 21 24 21z', '#e2483d') + shape('M24 21V9c8-3 17 2 19 14-4-3-6-1-7.5 3C33 22 29 21 24 21z', '#2fae8f')
    + dot(5.5, 24.5, 2.6, '#ffd75e') + dot(42.5, 24.5, 2.6, '#ffd75e') + dot(24, 9, 2.6, '#ffd75e') + eyes(28, 5) + line('M17 24l3 1M31 24l-3 1')
    + shape('M17 32q7 9 14 0z', '#8c2f2a') + dot(24, 31, 1.8, '#e2483d'),
  // Eye patch, hat and beard.
  Flint: back('#5fb3c4') + shoulders('#7c1f27') + head('#e2a878', 12, 13, 27) + shape('M12 28c0 12 6 16 12 16s12-4 12-16c-3 4-6 4-12 4s-9 0-12-4z', '#33251f')
    + line('M20 35.500q5 3 9-1', '#e9c3a3', 1.7) + shape('M4 20C10 6 38 6 44 20c-8-3-32-3-40 0z', '#26201d') + line('M5 19.500c8-3 30-3 38 0', '#f2b632', 1.5)
    + dot(24, 12, 2.3, '#fff') + line('M21 15.500l6 2M27 15.500l-6 2', '#fff', 1.2) + line('M12 22l24 5', '#26201d', 1.4) + shape('M26 23h8c1 6-7 7-8 0z', '#26201d') + dot(18, 26, 1.9, '#2b211c') + line('M15 22.500l5 .8'),
  // Dark curls, a green apron and an earring.
  Nora: back('#f0c987') + `<g fill="#3a2320">${[[12, 20], [10, 28], [13, 35], [36, 20], [38, 28], [35, 35], [18, 13], [24, 11], [30, 13]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6.5"/>`).join('')}</g>`
    + shoulders('#fff') + shape('M16 48V38h3v3h10v-3h3v10z', '#2f7d5b') + head('#b97a50', 11, 12.5, 27) + shape('M13 25c1-7 5-9 11-9s10 2 11 9c-4-1-7-3-9-6-3 4-8 6-13 6z', '#3a2320')
    + eyes(27.5, 5) + line('M16.5 23.500q2-1.5 4 0M27.5 23.500q2-1.5 4 0', '#3a2320', 1.3) + line('M20 33q4 3.5 8 0', '#5a2018') + dot(12.8, 32, 1.3, '#ffd75e') + dot(35.2, 32, 1.3, '#ffd75e'),
  // Shell behind, heavy eyelids.
  Moss: back('#d8e6a8') + shape('M3 48C3 24 12 15 24 15s21 9 21 33z', '#6b5a34') + line('M10 30l7 4M38 30l-7 4M8 42l8-1M40 42l-8-1', '#8d7a4b', 2) + shape('M17 48V34h14v14z', '#6fa058')
    + head('#83b86a', 13, 12, 24) + dot(17.5, 22, 4.3, '#fff') + dot(30.5, 22, 4.3, '#fff') + dot(18, 23.5, 1.9, '#2b211c') + dot(30, 23.5, 1.9, '#2b211c')
    + shape('M12.8 22c0-6 9.4-6 9.4 0z', '#5d9148') + shape('M25.8 22c0-6 9.4-6 9.4 0z', '#5d9148') + line('M16 30.500q8 4.5 16 0', '#2f5426') + dot(22.5, 27, .7, '#2f5426') + dot(25.5, 27, .7, '#2f5426'),
  // Pointed ears and a sly look.
  Vex: back('#3f5a6b') + shape('M8 5l12 10-10 12z', '#d96b27') + shape('M40 5L28 15l10 12z', '#d96b27') + shape('M10.5 10l6 6-5 5z', '#2b211c') + shape('M37.5 10l-6 6 5 5z', '#2b211c')
    + shape('M8 22c4-8 10-9 16-9s12 1 16 9c0 9-9 20-16 21C17 42 8 31 8 22z', '#e87f35') + shape('M8 22c5 1 10 4 16 12 6-8 11-11 16-12 0 9-9 20-16 21C17 42 8 31 8 22z', '#fdf3e7')
    + line('M14 23q3.5-2 6.5 1.500M34 23q-3.5-2-6.5 1.5', '#2b211c', 2.2) + `<ellipse cx="24" cy="36.5" rx="2.8" ry="2.1" fill="#2b211c"/>` + line('M24 38.500q3 2.5 6-1', '#2b211c', 1.4),
  // Bald, with a big ginger beard.
  Bruno: back('#4a4440') + shoulders('#6b4226') + dot(11.5, 25, 3, '#dba07a') + dot(36.5, 25, 3, '#dba07a') + head('#eab48f', 12.5, 14, 23)
    + shape('M11 24c0 15 6 21 13 21s13-6 13-21c-2 4-5 5-8 5H19c-3 0-6-1-8-5z', '#c4532a') + shape('M16 30q8-5 16 0-2 4-8 2-6 2-8-2z', '#a8411f') + line('M20.5 35.500h7', '#f3cdb3', 1.8)
    + eyes(22.5, 5.5) + line('M14.5 18.500l6 2M33.5 18.500l-6 2', '#a8411f', 2.6) + line('M20 13q3-1.5 5-.8', '#f7d2b8', 1.5),
  // Sharp black bob, hat and one round lens.
  Iris: back('#b7a6d6') + shoulders('#8a6d4b') + shape('M10 20h28v16c0 2-5 2-5 0V24H15v12c0 2-5 2-5 0z', '#1f1b26') + head('#f0cdb0', 10.8, 12.5, 27) + shape('M13 25v-6h22v6c-7-3-15-3-22 0z', '#1f1b26')
    + shape('M13 17c0-8 4-10 11-9 7-1 11 1 11 9z', '#8a6d4b') + shape('M7 19c8-4 26-4 34 0 1 2-3 3-17 3S6 21 7 19z', '#735a3d') + line('M13.5 16.200q10.5-2.5 21 0', '#3b2c1c', 2)
    + eyes(28, 5) + `<circle cx="29" cy="28" r="4.4" fill="#ffffff44" stroke="#d8a92e" stroke-width="1.4"/>` + line('M32 31.500l2 7', '#d8a92e', 1) + line('M21 34.500q3 1 6-.8', '#a33a3a'),
  // The mitre: he is a bishop.
  Bunker: back('#23324f') + shoulders('#f4efe2') + shape('M22 38h4v10h-4z', '#fdbf2d') + head('#ecc3a0', 11, 12, 29) + shape('M13 29c0 11 5 15 11 15s11-4 11-15c-2 4-4 5-7 5h-8c-3 0-5-1-7-5z', '#e8e5df')
    + shape('M12.5 23C11 14 17 7 24 2c7 5 13 12 11.5 21-7-2.5-16-2.5-23 0z', '#f4efe2') + line('M12.8 22.200c7-2.5 15.5-2.5 22.4 0', '#fdbf2d', 2.4) + line('M24 7.500v9M20.5 11h7', '#fdbf2d', 2.2)
    + eyes(28, 4.8, 1.7) + line('M16.5 25.200q2.5-1.5 5 0M26.5 25.200q2.5-1.5 5 0', '#c9c5bd', 1.8) + line('M20.5 36.500q3.5 2 7 0', '#a4704f', 1.6),
  // A screen for a face.
  Nova: back('#17323b') + line('M24 11V6', '#c5d3d8', 2) + dot(24, 5, 2.5, '#ff6b6b') + shape('M14 48v-6h20v6z', '#8fa3ab') + `<rect x="5" y="21" width="5" height="11" rx="2" fill="#8fa3ab"/><rect x="38" y="21" width="5" height="11" rx="2" fill="#8fa3ab"/>`
    + `<rect x="9" y="11" width="30" height="30" rx="8" fill="#dbe5e8"/><rect x="13" y="16" width="22" height="19" rx="5" fill="#10242b"/>` + dot(19, 24, 2.7, '#58f0d8') + dot(29, 24, 2.7, '#58f0d8') + line('M19.5 30q4.5 2.5 9 0', '#58f0d8', 1.8),
}

/** A bot's face as SVG. Our own drawing, so safe as HTML. */
/** The portrait of the named bot in a game, or nothing. */
export const faceOf = (name: string | undefined) => (name && Object.hasOwn(FACES, name) ? face(name) : undefined)

export const face = (name: string) => `<svg class="face" viewBox="0 0 48 48" aria-hidden="true">${FACES[name] ?? ''}</svg>`
