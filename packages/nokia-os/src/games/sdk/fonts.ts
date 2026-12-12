// The fonts a game on the stock phone draws with (plan 28 D12): the SDK's game digits and the
// four stock faces, as the glyph rows the font generator wrote.
import { GAME_DIGITS, type GameFonts } from "@heywood.dev/nokia-games-sdk";
import { STOCK_FONT_DATA } from "@heywood.dev/nokia-kit/ui/resources";

/** `ctx.fonts` of every session the stock phone starts. */
export const STOCK_GAME_FONTS: GameFonts = Object.freeze({
  game: GAME_DIGITS,
  small: STOCK_FONT_DATA.small,
  large: STOCK_FONT_DATA.large,
  digits: STOCK_FONT_DATA.digits,
  thin: STOCK_FONT_DATA.thin,
});
