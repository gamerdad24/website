// BRÄDET. Alla namn, ikoner, priser och kort i spelet ligger i den här filen. Allt är placeholders: byt fritt.
// Behåll antalet rutor (40) och ordningen. Filen används både av sidan och av spelservern,
// så servern måste läggas upp på nytt efter en ändring.

export const money = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US');

// Ord som används i spelets texter.
export const WORDS = { jail: 'Timeout', pass: 'hall pass', house: 'playhouse', hotel: 'bouncy castle' };

// Färggrupperna: färg på brädet och vad ett hus kostar.
export const SETS = {
  brown: { color: '#9a5b2e', house: 50 }, sky: { color: '#35c3f3', house: 50 },
  pink: { color: '#ff5fb0', house: 100 }, orange: { color: '#ff8a1f', house: 100 },
  red: { color: '#ee2b36', house: 150 }, yellow: { color: '#ffd21f', house: 150 },
  green: { color: '#17a34a', house: 200 }, blue: { color: '#2456e6', house: 200 },
};

const street = (set, icon, name, price, ...rent) => ({ k: 'street', set, icon, name, price, rent }); // hyra: tomt, 1–4 hus, hotell
const rail = (icon, name) => ({ k: 'rail', set: 'rail', icon, name, price: 200 });
const util = (icon, name) => ({ k: 'util', set: 'util', icon, name, price: 150 });
const surprise = { k: 'surprise', icon: '❓', name: 'Surprise' }, lunchbox = { k: 'lunchbox', icon: '🎒', name: 'Lunchbox' };

export const TILES = [
  { k: 'start', icon: '🏁', name: 'Drop-off', text: 'Collect $200 every time you pass.' },
  street('brown', '🪣', 'Sandbox', 60, 2, 10, 30, 90, 160, 250),
  lunchbox,
  street('brown', '💩', 'Mud Puddle', 60, 4, 20, 60, 180, 320, 450),
  { k: 'tax', icon: '💸', name: 'Lunch Money', n: 200, text: 'Pay $200.' },
  rail('🚌', 'School Bus'),
  street('sky', '🛝', 'The Slide', 100, 6, 30, 90, 270, 400, 550),
  surprise,
  street('sky', '🎠', 'Carousel', 100, 6, 30, 90, 270, 400, 550),
  street('sky', '🐒', 'Monkey Bars', 120, 8, 40, 100, 300, 450, 600),
  { k: 'jail', icon: '🪑', name: 'Timeout', text: 'Just visiting, unless you were sent here.' },
  street('pink', '🖍️', 'Crayon Corner', 140, 10, 50, 150, 450, 625, 750),
  util('📶', 'Free Wi-Fi'),
  street('pink', '🧴', 'Glue Table', 140, 10, 50, 150, 450, 625, 750),
  street('pink', '✨', 'Glitter Desk', 160, 12, 60, 180, 500, 700, 900),
  rail('🛒', 'Shopping Cart'),
  street('orange', '😴', 'Nap Room', 180, 14, 70, 200, 550, 750, 950),
  lunchbox,
  street('orange', '🧦', 'Lost and Found', 180, 14, 70, 200, 550, 750, 950),
  street('orange', '🎨', 'Art Wall', 200, 16, 80, 220, 600, 800, 1000),
  { k: 'free', icon: '🧸', name: 'Free Play', text: 'Nothing happens. Take a breath.' },
  street('red', '🧃', 'Juice Bar', 220, 18, 90, 250, 700, 875, 1050),
  surprise,
  street('red', '🍕', 'Pizza Friday', 220, 18, 90, 250, 700, 875, 1050),
  street('red', '🍗', 'Chicken Corner', 240, 20, 100, 300, 750, 925, 1100),
  rail('🍦', 'Ice Cream Truck'),
  street('yellow', '🎪', 'Circus Tent', 260, 22, 110, 330, 800, 975, 1150),
  street('yellow', '🎈', 'Ball Pit', 260, 22, 110, 330, 800, 975, 1150),
  util('🚽', 'The Only Toilet'),
  street('yellow', '🎤', 'Karaoke Stage', 280, 24, 120, 360, 850, 1025, 1200),
  { k: 'gojail', icon: '🚨', name: 'Go to Timeout', text: 'Straight there. You do not pass Drop-off.' },
  street('green', '🔨', 'Tool Shed', 300, 26, 130, 390, 900, 1100, 1275),
  street('green', '📦', 'Prop Storage', 300, 26, 130, 390, 900, 1100, 1275),
  lunchbox,
  street('green', '☕', 'Staff Room', 320, 28, 150, 450, 1000, 1200, 1400),
  rail('🛴', 'Stolen Scooter'),
  surprise,
  street('blue', '🖥️', 'Server Room', 350, 35, 175, 500, 1100, 1300, 1500),
  { k: 'tax', icon: '🪟', name: 'Broken Window', n: 100, text: 'Pay $100.' },
  street('blue', '👑', 'Admin Base', 400, 50, 200, 600, 1400, 1700, 2000),
];
export const RAIL = [25, 50, 100, 200];

// Korten. Vad de gör: cash (får eller betalar), go (gå till ruta nr), near (närmaste rail/util), back (backa),
// jail (till skamvrån), pass (gratis ut), each (får av eller betalar alla andra), fix [per hus, per hotell].
export const CARDS = {
  surprise: [
    { t: 'Someone yells "free candy". You run to Drop-off.', go: 0 },
    { t: 'The admin forgot to lock the door. Go to Admin Base.', go: 39 },
    { t: 'You smell fried chicken. Go to Chicken Corner.', go: 24 },
    { t: 'You are out of crayons. Go to Crayon Corner.', go: 11 },
    { t: 'You overslept. Take the School Bus.', go: 5 },
    { t: 'Catch the nearest ride. If someone owns it, pay double.', near: 'rail' },
    { t: 'Catch the nearest ride. If someone owns it, pay double.', near: 'rail' },
    { t: 'You really need it now. Go to the nearest utility. If someone owns it, pay 10 times the dice.', near: 'util' },
    { t: 'You dropped your sock. Go back 3 spaces.', back: 3 },
    { t: 'You ate the glue. Go to Timeout.', jail: 1 },
    { t: 'You found a hall pass. Keep it until you need it.', pass: 1 },
    { t: 'You sold homework answers.', cash: 150 },
    { t: 'The tooth fairy felt guilty.', cash: 50 },
    { t: 'You got caught running in the corridor.', cash: -15 },
    { t: 'You broke the swing. You were too big for it. Pay everyone.', each: -50 },
    { t: 'Rain got in everywhere. Pay $25 per playhouse and $100 per bouncy castle.', fix: [25, 100] },
  ],
  lunchbox: [
    { t: 'The bus is here. Go to Drop-off.', go: 0 },
    { t: 'The cashier counted wrong. In your favor.', cash: 200 },
    { t: 'You need glasses. And you sat on them.', cash: -50 },
    { t: 'You sold a sandwich at a criminal price.', cash: 50 },
    { t: 'A hall pass was stuck to the lid. Keep it.', pass: 1 },
    { t: 'You microwaved a fork. Go to Timeout.', jail: 1 },
    { t: 'It is your birthday. Everyone gives you money.', each: 10 },
    { t: 'Grandma sent a card with cash in it.', cash: 100 },
    { t: 'You won second prize in a drawing contest with two drawings.', cash: 10 },
    { t: 'The nurse charges for plasters now.', cash: -100 },
    { t: 'School trip to a parking lot. It was not free.', cash: -50 },
    { t: 'You found $25 in the couch. It is yours now.', cash: 25 },
    { t: 'You returned 400 cans at once.', cash: 100 },
    { t: 'Your piggy bank finally gave up.', cash: 100 },
    { t: 'A refund for something you never bought.', cash: 20 },
    { t: 'Safety inspection. Pay $40 per playhouse and $115 per bouncy castle.', fix: [40, 115] },
  ],
};
export const setTiles = set => TILES.map((t, i) => (t.set === set ? i : -1)).filter(i => i >= 0);
