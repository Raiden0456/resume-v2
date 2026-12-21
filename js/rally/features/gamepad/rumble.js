const TEXTURE_MS = 130;
const TEXTURE_INTERVAL_MS = 90;
const DRIFT_SLIP_START = 2.2;
const DRIFT_LEVEL_MIN = 0.07;
const DRIFT_LEVEL_PER_SLIP = 0.018;
const DRIFT_LEVEL_MAX = 0.24;
const WHEELSPIN_LEVEL = 0.2;
const LAND_IMPACT_MIN = 0.08;
const LAND_PHONE_IMPACT_MIN = 0.3;
const EXPLODE = { strong: 1, weak: 0.8, milliseconds: 380, phoneMilliseconds: 120 };
const SPLASH = { strong: 0.4, weak: 0.7, milliseconds: 220, phoneMilliseconds: 60 };
const LAND_STRONG = { min: 0.2, max: 1 };
const LAND_WEAK = { min: 0.1, max: 0.5 };
const LAND_MILLISECONDS = { min: 70, max: 220 };
const LAND_PHONE_MILLISECONDS = { min: 15, max: 60 };

function scale(range, strength) {
  return range.min + (range.max - range.min) * strength;
}

export function textureLevel(car) {
  if (!car.grounded || car.inWater) return 0;
  const drift = car.drift
    ? Math.min(DRIFT_LEVEL_MIN + (car.slip - DRIFT_SLIP_START) * DRIFT_LEVEL_PER_SLIP, DRIFT_LEVEL_MAX)
    : 0;
  return Math.max(drift, car.wheelspin * WHEELSPIN_LEVEL);
}

export function landingPulse(impact, pulse) {
  const strength = Math.min(Math.max(impact, 0), 1);
  pulse.strong = scale(LAND_STRONG, strength);
  pulse.weak = scale(LAND_WEAK, strength);
  pulse.milliseconds = scale(LAND_MILLISECONDS, strength);
  pulse.phoneMilliseconds = strength < LAND_PHONE_IMPACT_MIN ? 0 : scale(LAND_PHONE_MILLISECONDS, strength);
  return pulse;
}

function canRumble(pad) {
  return typeof pad?.vibrationActuator?.playEffect === "function";
}

function ignoreRejection() {}

export function createRumble(game, settings, activePad) {
  const phone = window.matchMedia("(pointer: coarse)");
  const effect = { startDelay: 0, duration: 0, strongMagnitude: 0, weakMagnitude: 0 };
  const landing = { strong: 0, weak: 0, milliseconds: 0, phoneMilliseconds: 0 };
  let busyUntil = 0;
  let nextTextureAt = 0;

  function play(pad, strong, weak, milliseconds) {
    effect.duration = milliseconds;
    effect.strongMagnitude = strong;
    effect.weakMagnitude = weak;
    pad.vibrationActuator.playEffect("dual-rumble", effect)?.catch(ignoreRejection);
  }

  function pulse({ strong, weak, milliseconds, phoneMilliseconds }) {
    if (!settings.vibration || game.isPaused()) return;
    const pad = activePad();
    if (canRumble(pad)) {
      play(pad, strong, weak, milliseconds);
      busyUntil = performance.now() + milliseconds;
    } else if (!pad && phoneMilliseconds && phoneCanVibrate()) navigator.vibrate(phoneMilliseconds);
  }

  function phoneCanVibrate() {
    return (
      phone.matches &&
      typeof navigator.vibrate === "function" &&
      navigator.userActivation?.hasBeenActive !== false
    );
  }

  return {
    phoneSupported: () => phone.matches && typeof navigator.vibrate === "function",
    land(impact) {
      if (impact >= LAND_IMPACT_MIN) pulse(landingPulse(impact, landing));
    },
    explode: () => pulse(EXPLODE),
    splash: () => pulse(SPLASH),
    texture(car, now) {
      if (!settings.vibration || now < nextTextureAt || now < busyUntil) return;
      if (game.quality() === "eco" || !game.isDriving()) return;
      const level = textureLevel(car);
      if (!level) return;
      const pad = activePad();
      if (!canRumble(pad)) return;
      nextTextureAt = now + TEXTURE_INTERVAL_MS;
      play(pad, 0, level, TEXTURE_MS);
    },
    stop() {
      busyUntil = 0;
      const pad = activePad();
      if (canRumble(pad)) pad.vibrationActuator.reset?.()?.catch(ignoreRejection);
    },
  };
}
