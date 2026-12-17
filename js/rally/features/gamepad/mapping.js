export const BUTTON = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  rightBumper: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  back: 8,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
};
export const BUTTON_COUNT = 17;
export const AXIS = { steer: 0, scroll: 3 };
export const STICK_DEADZONE = 0.14;
export const TRIGGER_DEADZONE = 0.06;
const STEER_LINEAR_SHARE = 0.55;

export function applyDeadzone(value, deadzone) {
  const magnitude = Math.abs(value);
  if (!(magnitude > deadzone)) return 0;
  return Math.sign(value) * Math.min((magnitude - deadzone) / (1 - deadzone), 1);
}

export function steerCurve(value) {
  const magnitude = Math.min(Math.abs(value), 1);
  return (
    Math.sign(value) *
    magnitude *
    (STEER_LINEAR_SHARE + (1 - STEER_LINEAR_SHARE) * magnitude * magnitude)
  );
}

export function stickSteer(axis) {
  return steerCurve(applyDeadzone(axis, STICK_DEADZONE));
}

export function isPressed(pad, index) {
  return Boolean(pad.buttons[index]?.pressed);
}

function triggerValue(pad, index) {
  return applyDeadzone(pad.buttons[index]?.value ?? 0, TRIGGER_DEADZONE);
}

export function readControl(pad, control) {
  const digitalSteer =
    Number(isPressed(pad, BUTTON.right)) - Number(isPressed(pad, BUTTON.left));
  control.steer = digitalSteer || stickSteer(pad.axes[AXIS.steer] ?? 0);
  control.throttle =
    triggerValue(pad, BUTTON.rightTrigger) - triggerValue(pad, BUTTON.leftTrigger);
  control.handbrake = isPressed(pad, BUTTON.a) || isPressed(pad, BUTTON.rightBumper);
  return control.steer !== 0 || control.throttle !== 0 || control.handbrake;
}
