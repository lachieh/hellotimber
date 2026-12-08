// Each reference's two files, beside this module: `ref-NN.webp` and its `-thumb.webp`. Never
// inlined: 60 small images as data URLs would triple the post's script.
const FILES = import.meta.glob<string>("../references/*.webp", {
  eager: true,
  query: "?url&no-inline",
  import: "default",
});

function file(name: string): string {
  const url = FILES[`../references/${name}.webp`];
  if (url === undefined) throw new Error(`references/${name}.webp is missing.`);
  return url;
}

// Dated screen captures in capture order.
export const REFERENCES = [
  {
    id: "ref-01",
    alt: "Cingular standby screen with signal, battery, clock and Menu label",
    width: 192,
    height: 129,
  },
  {
    id: "ref-02",
    alt: "Phone book main menu with an address book and handset icon",
    width: 192,
    height: 134,
  },
  {
    id: "ref-03",
    alt: "Messages main menu with an envelope and handset icon",
    width: 192,
    height: 138,
  },
  {
    id: "ref-04",
    alt: "Chat main menu with a speech bubble and handset icon",
    width: 192,
    height: 129,
  },
  {
    id: "ref-05",
    alt: "Call register main menu with arrows and a handset icon",
    width: 192,
    height: 139,
  },
  {
    id: "ref-06",
    alt: "Tones main menu with musical notes and a handset icon",
    width: 192,
    height: 140,
  },
  {
    id: "ref-07",
    alt: "Settings main menu with a spanner and handset icon",
    width: 192,
    height: 137,
  },
  {
    id: "ref-08",
    alt: "Call divert main menu with a bent arrow and handset icon",
    width: 192,
    height: 137,
  },
  {
    id: "ref-09",
    alt: "Games main menu with game symbols and a handset icon",
    width: 192,
    height: 132,
  },
  {
    id: "ref-10",
    alt: "Calculator main menu with a calculator icon",
    width: 192,
    height: 143,
  },
  {
    id: "ref-11",
    alt: "Reminders main menu with a notepad and handset icon",
    width: 192,
    height: 122,
  },
  {
    id: "ref-12",
    alt: "Clock main menu with a calendar, clock and handset icon",
    width: 192,
    height: 132,
  },
  {
    id: "ref-13",
    alt: "Profiles main menu with a segmented circle and handset icon",
    width: 192,
    height: 140,
  },
  {
    id: "ref-14",
    alt: "Ringing tone setting showing Nokia tune",
    width: 192,
    height: 132,
  },
  {
    id: "ref-15",
    alt: "Incoming call alert setting showing Ringing",
    width: 192,
    height: 139,
  },
  {
    id: "ref-16",
    alt: "Screen saver options with Off selected above On and Timeout",
    width: 192,
    height: 138,
  },
  {
    id: "ref-17",
    alt: "Done confirmation with an empty dotted square during its animation",
    width: 192,
    height: 132,
  },
  {
    id: "ref-18",
    alt: "Done confirmation with a partial tick during its animation",
    width: 192,
    height: 139,
  },
  {
    id: "ref-19",
    alt: "Done confirmation with the completed tick",
    width: 186,
    height: 144,
  },
  {
    id: "ref-20",
    alt: "Screen saver preview of two hands with Use below",
    width: 192,
    height: 140,
  },
  {
    id: "ref-21",
    alt: "A later capture of the two-hands screen saver preview",
    width: 192,
    height: 137,
  },
  {
    id: "ref-22",
    alt: "Screen saver preview of a face wearing headphones",
    width: 192,
    height: 137,
  },
  {
    id: "ref-23",
    alt: "Screen saver preview of a whistling face and one musical note",
    width: 192,
    height: 137,
  },
  {
    id: "ref-24",
    alt: "Screen saver preview of a singing face and several musical notes",
    width: 192,
    height: 137,
  },
  {
    id: "ref-25",
    alt: "Screen saver preview of four smiling faces",
    width: 192,
    height: 137,
  },
  {
    id: "ref-26",
    alt: "Another capture of the two-hands screen saver preview",
    width: 192,
    height: 137,
  },
  {
    id: "ref-27",
    alt: "Screen saver preview of a beach with an umbrella and sun",
    width: 192,
    height: 137,
  },
  {
    id: "ref-28",
    alt: "Screen saver preview of two dancing figures and a musical note",
    width: 192,
    height: 137,
  },
  {
    id: "ref-29",
    alt: "Close-up of the Cingular standby screen and its status icons",
    width: 192,
    height: 136,
  },
  {
    id: "ref-30",
    alt: "Phone book list with Add name selected between Search and Erase",
    width: 192,
    height: 133,
  },
].map(({ id, ...image }) => ({
  ...image,
  src: file(id),
  thumbnail: file(`${id}-thumb`),
}));
