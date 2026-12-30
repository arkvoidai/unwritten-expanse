import { Game } from "./game/Game";
const game = new Game();
Object.assign(window, { game });
void game.start();
