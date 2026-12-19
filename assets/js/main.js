import { initField } from "./scene.js";
import { initDemos } from "./demos.js";
import { initUi } from "./ui.js";

initUi();
initDemos();

const canvas = document.getElementById("field");
if (canvas) initField(canvas);