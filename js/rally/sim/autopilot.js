import {
  CROSSINGS,
  FINISH_LINE,
  ROUTES,
  SNOW_LINE,
  crossingCoordinates,
  crossingPoint,
  driveHeightAt,
  roadAt,
} from "../world/world.js";
import { DOWNHILL_BONUS, GRAVITY, TOP_SPEED } from "./physics.js";

const TUNING = {
  defaultPace: 0.6,
  lateralGrip: [4, 21],
  cruiseSpeed: [18, TOP_SPEED + DOWNHILL_BONUS],
  brakingRate: [8, 19],
  snowGripFactor: 0.6,
  crestLoad: 0.3,
  cornerFloorSpeed: 9,
  curvatureWindow: 7,
  lookaheadBase: 5,
  lookaheadTime: 0.34,
  steerGain: 1.9,
  counterSteer: 0.03,
  speedGain: 1,
  brakeAnticipationTime: 0.12,
  jumpSpeed: 31,
  jumpRunUp: 46,
  jumpAxisLead: 12,
  jumpEdgeMargin: 3.5,
  bridgeSpeed: [20, 30],
  bridgeGrip: 10,
  bridgeMargin: 14,
  offLineSlowdown: 2.2,
  offLineFreeShare: 0.5,
  recoverySpeed: 9,
  turnAroundAngle: 1.75,
  turnAroundThrottle: 0.6,
  finishRunOut: 16,
  finishTolerance: 1,
  parkedSpeed: 0.6,
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mix = ([slow, fast], pace) => slow + (fast - slow) * pace;
const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

function buildCourse() {
  const points = [];
  for (const route of ROUTES)
    for (const [x, z] of route.samples) {
      const last = points[points.length - 1];
      const length = last ? Math.hypot(x - last.x, z - last.z) : 0;
      if (last && !length) continue;
      const elevation = driveHeightAt(x, z);
      points.push({
        x,
        z,
        elevation,
        progress: last ? last.progress + length : 0,
        width: route.width,
        snow: elevation > SNOW_LINE,
      });
    }
  for (let i = 0; i < points.length; i++) {
    const from = points[Math.max(0, i - 1)],
      to = points[Math.min(points.length - 1, i + 1)];
    points[i].heading = Math.atan2(to.x - from.x, -(to.z - from.z));
    points[i].grade = (to.elevation - from.elevation) / (to.progress - from.progress);
  }
  return points;
}

const COURSE = buildCourse();
const COURSE_LENGTH = COURSE[COURSE.length - 1].progress;
const JUMPS = CROSSINGS.filter((crossing) => crossing.type === "jump");
const BRIDGES = CROSSINGS.filter((crossing) => crossing.type === "bridge");

function indexAt(progress) {
  let low = 0,
    high = COURSE.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (COURSE[middle].progress <= progress) low = middle;
    else high = middle - 1;
  }
  return low;
}

function pointAt(progress) {
  const last = COURSE[COURSE.length - 1];
  if (progress >= COURSE_LENGTH) {
    const beyond = progress - COURSE_LENGTH;
    return {
      x: last.x + Math.sin(FINISH_LINE.heading) * beyond,
      z: last.z - Math.cos(FINISH_LINE.heading) * beyond,
    };
  }
  const index = indexAt(Math.max(0, progress)),
    from = COURSE[index],
    to = COURSE[index + 1];
  const fraction = clamp((progress - from.progress) / (to.progress - from.progress), 0, 1);
  return { x: from.x + (to.x - from.x) * fraction, z: from.z + (to.z - from.z) * fraction };
}

function bendAt(index, window) {
  const progress = COURSE[index].progress;
  const from = COURSE[indexAt(Math.max(0, progress - window))],
    to = COURSE[indexAt(Math.min(COURSE_LENGTH, progress + window))];
  const span = to.progress - from.progress;
  return {
    curvature: Math.abs(wrapAngle(to.heading - from.heading)) / span,
    crest: Math.max(0, from.grade - to.grade) / span,
  };
}

function jumpZone(jump) {
  const lip = crossingPoint(jump, -jump.gap);
  const rampEnd = jump.gap + jump.rampLength;
  const roadAfter = pointAt(jump.progress + rampEnd);
  const reach = jump.halfWidth - TUNING.jumpEdgeMargin;
  const across = clamp(crossingCoordinates(jump, roadAfter.x, roadAfter.z).across, -reach, reach);
  const touchdown = crossingPoint(jump, rampEnd, across);
  const length = Math.hypot(touchdown.x - lip.x, touchdown.z - lip.z);
  return {
    lip,
    directionX: (touchdown.x - lip.x) / length,
    directionZ: (touchdown.z - lip.z) / length,
    from: jump.progress - jump.gap - jump.rampLength - TUNING.jumpRunUp,
    aimFrom: jump.progress - jump.gap - jump.rampLength - TUNING.jumpAxisLead,
    takeoff: jump.progress - jump.gap,
    landing: jump.progress + jump.gap,
  };
}

function buildSpeedProfile(pace) {
  const grip = mix(TUNING.lateralGrip, pace),
    cruise = mix(TUNING.cruiseSpeed, pace),
    braking = mix(TUNING.brakingRate, pace),
    bridgeSpeed = mix(TUNING.bridgeSpeed, pace);
  const zones = JUMPS.map((jump) => jumpZone(jump));
  const inRunUp = (point) =>
    zones.some((zone) => point.progress >= zone.from && point.progress <= zone.takeoff);
  const speeds = COURSE.map((point, index) => {
    if (inRunUp(point)) return TUNING.jumpSpeed;
    const { curvature, crest } = bendAt(index, TUNING.curvatureWindow);
    const onBridge = BRIDGES.some(
      (bridge) =>
        point.progress >= bridge.progress + bridge.deckStart - TUNING.bridgeMargin &&
        point.progress <= bridge.progress + bridge.deckEnd,
    );
    const available =
      (onBridge ? Math.min(grip, TUNING.bridgeGrip) : grip) *
      (point.snow ? TUNING.snowGripFactor : 1);
    const corner = curvature ? Math.sqrt(available / curvature) : cruise;
    const crestSpeed = crest ? Math.sqrt((TUNING.crestLoad * GRAVITY) / crest) : cruise;
    return clamp(
      Math.min(corner, crestSpeed),
      TUNING.cornerFloorSpeed,
      onBridge ? bridgeSpeed : cruise,
    );
  });
  for (let i = COURSE.length - 2; i >= 0; i--) {
    const distance = COURSE[i + 1].progress - COURSE[i].progress;
    speeds[i] = Math.min(speeds[i], Math.sqrt(speeds[i + 1] ** 2 + 2 * braking * distance));
  }
  COURSE.forEach((point, index) => {
    if (inRunUp(point)) speeds[index] = TUNING.jumpSpeed;
  });
  return { speeds, zones };
}

function nearestProgress(car) {
  const road = roadAt(car.x, car.z);
  if (road) return { progress: road.progress, distance: road.distance };
  let best = COURSE[0],
    bestDistance = Infinity;
  for (const point of COURSE) {
    const distance = Math.hypot(car.x - point.x, car.z - point.z);
    if (distance < bestDistance) {
      best = point;
      bestDistance = distance;
    }
  }
  return { progress: best.progress, distance: bestDistance };
}

export function createAutopilot(options = {}) {
  const pace = clamp(options.pace ?? TUNING.defaultPace, 0, 1);
  const { speeds, zones } = buildSpeedProfile(pace);
  let finished = false;

  function aimPoint(car, progress, lookahead, zone) {
    if (!zone || progress < zone.aimFrom) return pointAt(progress + lookahead);
    const along =
      (car.x - zone.lip.x) * zone.directionX + (car.z - zone.lip.z) * zone.directionZ + lookahead;
    return { x: zone.lip.x + zone.directionX * along, z: zone.lip.z + zone.directionZ * along };
  }

  function park(forward) {
    const rolling = Math.abs(forward) > TUNING.parkedSpeed;
    return { throttle: rolling ? -Math.sign(forward) : 0, steer: 0, handbrake: !rolling };
  }

  function control(car) {
    const finishAlong =
      (car.x - FINISH_LINE.x) * Math.sin(FINISH_LINE.heading) -
      (car.z - FINISH_LINE.z) * Math.cos(FINISH_LINE.heading);
    const { progress, distance } = nearestProgress(car);
    if (progress > COURSE_LENGTH - TUNING.finishTolerance && finishAlong > TUNING.finishRunOut)
      finished = true;
    if (!car.grounded) return { throttle: 1, steer: 0, handbrake: false };

    const sideways = car.vx * Math.cos(car.heading) + car.vz * Math.sin(car.heading);
    const forward = car.vx * Math.sin(car.heading) - car.vz * Math.cos(car.heading);
    if (finished) return park(forward);

    const lookahead = TUNING.lookaheadBase + TUNING.lookaheadTime * car.speed;
    const zone = zones.find(({ from, landing }) => progress >= from && progress <= landing);
    const aim = aimPoint(car, progress, lookahead, zone);
    const error = wrapAngle(Math.atan2(aim.x - car.x, -(aim.z - car.z)) - car.heading);
    if (Math.abs(error) > TUNING.turnAroundAngle)
      return {
        throttle: forward > TUNING.recoverySpeed ? 0 : TUNING.turnAroundThrottle,
        steer: Math.sign(error) || 1,
        handbrake: false,
      };

    const steer = clamp(TUNING.steerGain * error + TUNING.counterSteer * sideways, -1, 1);
    const anticipated = progress + Math.max(0, forward) * TUNING.brakeAnticipationTime;
    const profileSpeed = speeds[indexAt(clamp(anticipated, 0, COURSE_LENGTH))];
    const halfWidth = COURSE[indexAt(clamp(progress, 0, COURSE_LENGTH))].width / 2;
    const offLine =
      Math.max(0, distance - halfWidth * TUNING.offLineFreeShare) + Math.abs(error) * halfWidth;
    const committedToJump = zone && progress <= zone.takeoff;
    const target = committedToJump
      ? profileSpeed
      : Math.max(TUNING.recoverySpeed, profileSpeed - TUNING.offLineSlowdown * offLine);
    return {
      throttle: clamp((target - forward) * TUNING.speedGain, -1, 1),
      steer,
      handbrake: false,
    };
  }

  return {
    control,
    reset() {
      finished = false;
    },
  };
}
