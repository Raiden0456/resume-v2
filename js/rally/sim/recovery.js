import { CROSSINGS, crossingCoordinates, crossingDeckHeight, roadAt } from "../world/world.js";

const SPLASH_DELAY = 0.75,
  RESPAWN_DELAY = 0.8;
const FALL_AIRTIME = 1.65,
  FALL_SPEED = -10;
const SAFE_JUMP_AIRTIME = 2.7;

function launchRamp(launch) {
  for (const crossing of CROSSINGS) {
    if (crossing.type !== "jump") continue;
    const { along, across } = crossingCoordinates(crossing, launch.x, launch.z);
    if (
      along >= -crossing.gap - crossing.rampLength &&
      along <= -crossing.gap + 3 &&
      Math.abs(across) < crossing.halfWidth + 1 &&
      Math.abs(launch.y - crossingDeckHeight(crossing, along)) < 3
    )
      return crossing;
  }
  return null;
}

function overLanding(jump, car) {
  const { along, across } = crossingCoordinates(jump, car.x, car.z);
  return (
    Math.abs(across) < jump.halfWidth + 5 &&
    along > -jump.gap - 4 &&
    along < jump.gap + jump.rampLength + 20
  );
}

function offCourse(car) {
  const road = roadAt(car.x, car.z);
  return !road || road.distance > road.width / 2 + 6 || Math.abs(car.y - road.y) > 22;
}

export class RallyRecovery {
  constructor() {
    this.reset();
  }

  reset(car) {
    this.waterTime = 0;
    this.crashed = false;
    this.remaining = 0;
    this.jump = null;
    this.lastGrounded = car?.grounded ? { x: car.x, y: car.y, z: car.z } : null;
  }

  update(car, dt) {
    if (this.crashed) {
      this.remaining -= dt;
      return this.remaining <= 0 ? "respawn" : null;
    }
    // Water entry starts the effect immediately; the later "splash" event requests bank recovery.
    const enteringWater = car.inWater && this.waterTime === 0;
    this.waterTime = car.inWater ? this.waterTime + dt : 0;
    if (this.waterTime > SPLASH_DELAY) return "splash";
    if (enteringWater) return "water-entry";
    if (car.grounded) {
      const launch = (this.lastGrounded ||= { x: 0, y: 0, z: 0 });
      launch.x = car.x;
      launch.y = car.y;
      launch.z = car.z;
      this.jump = null;
      return null;
    }
    if (this.lastGrounded) {
      // Classify the takeoff once. Flying over a ramp later must not grant landing protection.
      this.jump = launchRamp(this.lastGrounded);
      this.lastGrounded = null;
    }
    if (car.inWater || car.airtime <= FALL_AIRTIME || car.vy >= FALL_SPEED) return null;
    // A ramp launch gets a generous landing corridor, but only for a limited time in the air.
    if (this.jump && car.airtime < SAFE_JUMP_AIRTIME && overLanding(this.jump, car)) return null;
    if (!offCourse(car)) return null;
    this.crashed = true;
    this.remaining = RESPAWN_DELAY;
    return "explode";
  }
}
