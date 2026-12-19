import { createSnow, createFireflies, createMist } from "./weather/particles.js";
import { createToggle } from "../ui/toggle.js";
import { snowAmount, lowlandAmount, starTime, hash, loadSettings, saveSettings } from "./weather/zones.js";

export const styles = true;

const FIREFLY_CEILING_STAGE = "FOREST ESSES";
const FIREFLY_OPACITY = 0.85;
const VISIBLE_THRESHOLD = 0.001;
const ECO_SHARE = 0.5;
const STAR_DURATION_MS = 900;
const STAR_LEFT_MIN = 8;
const STAR_LEFT_SPREAD = 55;
const STAR_TOP_MIN = 6;
const STAR_TOP_SPREAD = 18;
const STAR_TRAVEL = "translate(32vw, 12vh)";
const WISH_LINE = "Make a wish. Or a pull request.";

function stageCeiling(world, name) {
  const stage = world.ROUTES.find((route) => route.name === name);
  return Math.max(...stage.points.map((point) => point[2]));
}

export default async function (game) {
  const THREE = game.three;
  const { scene, camera, renderer, cameraRig } = game.graphics;
  const settings = loadSettings(game.storage);
  const fireflyCeiling = stageCeiling(game.world, FIREFLY_CEILING_STAGE);
  const snow = createSnow(THREE);
  const fireflies = createFireflies(THREE, game.world);
  const mist = createMist(THREE, game.world, game.world.MEADOW_LINE);
  const layers = [snow, fireflies, mist];
  const star = document.createElement("div");
  star.className = "weather-star";
  star.setAttribute("aria-hidden", "true");
  game.hud.mount(star, "overlay");

  let clock = 0,
    skyClock = 0,
    starIndex = 0,
    eco = false;

  function applyQuality(quality) {
    eco = quality === "eco";
    const share = eco ? ECO_SHARE : 1;
    snow.object.geometry.setDrawRange(0, Math.round(snow.count * share));
    fireflies.object.geometry.setDrawRange(0, Math.round(fireflies.count * share));
  }

  for (const layer of layers) {
    layer.object.visible = true;
    scene.add(layer.object);
  }
  renderer.compile(scene, camera);
  for (const layer of layers) layer.object.visible = false;
  applyQuality(game.quality());

  const toggle = createToggle({
    label: "Weather",
    hint: "Snow up top, fireflies and mist down low.",
    checked: settings.enabled,
    onChange(enabled) {
      settings.enabled = enabled;
      saveSettings(game.storage, settings);
    },
  });
  game.hud.mount(toggle.root, "settings");
  game.events.on("quality", ({ quality }) => applyQuality(quality));

  function setVisible(layer, visible) {
    if (layer.object.visible !== visible) layer.object.visible = visible;
  }

  function shootStar() {
    star.style.left = `${STAR_LEFT_MIN + hash(starIndex) * STAR_LEFT_SPREAD}%`;
    star.style.top = `${STAR_TOP_MIN + hash(starIndex + 1) * STAR_TOP_SPREAD}%`;
    star.animate(
      [
        { opacity: 0, transform: "translate(0, 0) rotate(20deg)" },
        { opacity: 1, offset: 0.2 },
        { opacity: 0, transform: `${STAR_TRAVEL} rotate(20deg)` },
      ],
      { duration: STAR_DURATION_MS, easing: "ease-out" },
    );
    if (!settings.wished) {
      settings.wished = true;
      saveSettings(game.storage, settings);
      game.announce(WISH_LINE);
    }
  }

  function updateSky(dt, frame) {
    if (frame.paused || frame.reducedMotion || !game.isDriving()) return;
    skyClock += dt;
    if (skyClock < starTime(starIndex)) return;
    shootStar();
    starIndex++;
  }

  return {
    update(dt, frame) {
      if (!settings.enabled) {
        for (const layer of layers) setVisible(layer, false);
        return;
      }
      if (!frame.reducedMotion) clock += dt;
      const altitude = cameraRig.focus.y;
      const pixelRatio = renderer.getPixelRatio();
      const snowLevel = snowAmount(altitude, game.world.SNOW_LINE);
      const fireflyLevel = lowlandAmount(altitude, fireflyCeiling);
      const mistLevel = eco ? 0 : lowlandAmount(altitude, game.world.MEADOW_LINE);
      setVisible(snow, snowLevel > VISIBLE_THRESHOLD);
      setVisible(fireflies, fireflyLevel > VISIBLE_THRESHOLD);
      setVisible(mist, mistLevel > VISIBLE_THRESHOLD);
      snow.uniforms.time.value = clock;
      snow.uniforms.amount.value = snowLevel;
      snow.uniforms.pixelRatio.value = pixelRatio;
      snow.uniforms.center.value.copy(cameraRig.focus);
      fireflies.uniforms.time.value = clock;
      fireflies.uniforms.pixelRatio.value = pixelRatio;
      fireflies.uniforms.opacity.value = fireflyLevel * FIREFLY_OPACITY;
      mist.uniforms.time.value = clock;
      mist.uniforms.opacity.value = mistLevel * mist.maxOpacity;
      updateSky(dt, frame);
    },
  };
}
