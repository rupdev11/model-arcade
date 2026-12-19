import { initField } from "./scene.js";
import { initDemos } from "./demos.js";
import { initUi } from "./ui.js";
import { initHud } from "./hud.js";

initUi();
initDemos();
initHud();

const canvas = document.getElementById("field");
if (canvas) initField(canvas);