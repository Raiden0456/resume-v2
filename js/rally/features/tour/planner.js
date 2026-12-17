const BRAKE_WINDOW = 90;
const APPROACH_DECELERATION = 5;
const CREEP_SPEED = 3;
const PARK_DISTANCE = 1.5;
const PASSED_MARGIN = 9;
const SPEED_GAIN = 1;
export const PARKED_SPEED = 0.6;
export const CHAUFFEUR_PACE = 0.3;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createStopPlan(landmarks, crossings) {
  const landings = crossings
    .filter((crossing) => crossing.type === "jump")
    .map((jump) => jump.progress + jump.gap + jump.rampLength);
  return landmarks.map((sight) => {
    const parkAt = sight.courseDistance;
    let brakeFrom = parkAt - BRAKE_WINDOW;
    // Braking before a jump has landed would drop the car into the river.
    for (const landing of landings) if (landing < parkAt) brakeFrom = Math.max(brakeFrom, landing);
    return { sight, parkAt, brakeFrom };
  });
}

export function nextStopIndex(plan, progress, servedIndex) {
  for (let i = servedIndex + 1; i < plan.length; i++)
    if (plan[i].parkAt + PASSED_MARGIN >= progress) return i;
  return plan.length;
}

export function forwardSpeed(car) {
  return car.vx * Math.sin(car.heading) - car.vz * Math.cos(car.heading);
}

export function parkControl(control, forward) {
  const rolling = Math.abs(forward) > PARKED_SPEED;
  control.throttle = rolling ? -Math.sign(forward) : 0;
  control.steer = 0;
  control.handbrake = !rolling;
  return control;
}

export function approachControl(control, forward, remaining) {
  if (remaining <= PARK_DISTANCE) return parkControl(control, forward);
  const limit = Math.max(
    CREEP_SPEED,
    Math.sqrt(2 * APPROACH_DECELERATION * (remaining - PARK_DISTANCE)),
  );
  control.throttle = Math.min(control.throttle, clamp((limit - forward) * SPEED_GAIN, -1, 1));
  return control;
}

export function steerToStop(control, car, progress, stop) {
  if (!stop || !car.grounded || progress < stop.brakeFrom) return control;
  return approachControl(control, forwardSpeed(car), stop.parkAt - progress);
}
