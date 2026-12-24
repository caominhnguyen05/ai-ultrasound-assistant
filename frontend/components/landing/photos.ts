// Imported rather than linked by path: the address then changes with the file's content, so the
// browser may keep a picture for good, and Next makes its blurred preview at build time.
import assess from "@/public/landing/assess.webp";
import chambers from "@/public/landing/chambers.jpg";
import coat from "@/public/landing/coat.jpg";
import console_ from "@/public/landing/console.jpg";
import doctor from "@/public/landing/doctor.jpg";
import docx from "@/public/landing/docx.webp";
import gel from "@/public/landing/gel.jpg";
import history from "@/public/landing/history.webp";
import keys from "@/public/landing/keys.jpg";
import probe from "@/public/landing/probe.jpg";
import recording from "@/public/landing/recording.webp";
import room from "@/public/landing/room.jpg";
import values from "@/public/landing/values.webp";

export const PHOTOS = {
  assess, chambers, coat, console: console_, doctor, docx, gel, history, keys, probe, recording, room, values,
};
