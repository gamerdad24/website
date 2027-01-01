// Alla spel som servern kan. Ett nytt spel: lägg till en rad här och en rad i /games/shared/games.js.
import original from './cah/cards/original.txt';
import nya from './cah/cards/nya.txt';
import { parseDeck } from './cah/deck.js';
import { makeCah } from './cah/engine.js';
import { Uno } from './uno/engine.js';
import { Monopoly } from './monopoly/engine.js';

export const GAMES = {
  cah: makeCah([...parseDeck(original, 'o'), ...parseDeck(nya, 'n')]),
  uno: Uno,
  monopoly: Monopoly,
};
