/**
 * Real-time body pose landmark smoothing & anatomical geometry solver
 * for MediaPipe PoseLandmarker (33 landmarks).
 */

export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface SmoothedBodyGeometry {
  valid: boolean;
  /** True when synthesized by Manual Mirror Assist instead of live pose landmarks */
  isManualFallback?: boolean;
  confidence: number;
  /** Mirrored/screen-space normalized coordinates [0..1] */
  leftShoulder: PoseLandmark;
  rightShoulder: PoseLandmark;
  leftHip: PoseLandmark;
  rightHip: PoseLandmark;
  leftElbow: PoseLandmark;
  rightElbow: PoseLandmark;
  leftWrist: PoseLandmark;
  rightWrist: PoseLandmark;
  leftKnee: PoseLandmark;
  rightKnee: PoseLandmark;
  leftAnkle: PoseLandmark;
  rightAnkle: PoseLandmark;
  nose: PoseLandmark;
  /** Derived metrics in normalized frame units */
  shoulderMidX: number;
  shoulderMidY: number;
  hipMidX: number;
  hipMidY: number;
  torsoMidX: number;
  torsoMidY: number;
  shoulderWidth: number;
  hipWidth: number;
  torsoLength: number;
  legLength: number;
  /** Roll tilt of shoulders in radians */
  shoulderRollRad: number;
  /** Estimated yaw rotation (-1..+1) from 3D Z-depth difference of shoulders */
  torsoYaw: number;
  /** Lateral velocity for dynamic cloth sway */
  lateralVelocity: number;
  /** Detected orientation relative to camera */
  facing: "front" | "back";
  /** True when forearms/wrists are closer to camera than torso (for occlusion priority) */
  leftArmInFront: boolean;
  rightArmInFront: boolean;
  visibleLandmarksCount: number;
}

// MediaPipe Pose Landmark indices
export const MP = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

/**
 * Generates an anatomically centered body frame for Manual Mirror Assist
 * when a user is seated very close to a laptop webcam or in low light.
 */
export function createCenteredFallbackGeometry(
  centerX = 0.5,
  shoulderY = 0.34,
  shoulderWidth = 0.28
): SmoothedBodyGeometry {
  const halfS = shoulderWidth * 0.5;
  const torsoLength = shoulderWidth * 1.48;
  const hipY = shoulderY + torsoLength;
  const halfH = halfS * 0.82;
  const legLength = torsoLength * 1.5;

  const ls: PoseLandmark = { x: centerX - halfS, y: shoulderY, z: 0, visibility: 0.8 };
  const rs: PoseLandmark = { x: centerX + halfS, y: shoulderY, z: 0, visibility: 0.8 };
  const lh: PoseLandmark = { x: centerX - halfH, y: hipY, z: 0, visibility: 0.7 };
  const rh: PoseLandmark = { x: centerX + halfH, y: hipY, z: 0, visibility: 0.7 };
  const le: PoseLandmark = { x: centerX - halfS * 1.18, y: shoulderY + torsoLength * 0.45, z: 0, visibility: 0.6 };
  const re: PoseLandmark = { x: centerX + halfS * 1.18, y: shoulderY + torsoLength * 0.45, z: 0, visibility: 0.6 };
  const lw: PoseLandmark = { x: centerX - halfS * 1.24, y: shoulderY + torsoLength * 0.85, z: 0, visibility: 0.5 };
  const rw: PoseLandmark = { x: centerX + halfS * 1.24, y: shoulderY + torsoLength * 0.85, z: 0, visibility: 0.5 };
  const lk: PoseLandmark = { x: centerX - halfH * 0.9, y: hipY + legLength * 0.5, z: 0, visibility: 0.5 };
  const rk: PoseLandmark = { x: centerX + halfH * 0.9, y: hipY + legLength * 0.5, z: 0, visibility: 0.5 };
  const la: PoseLandmark = { x: centerX - halfH * 0.9, y: hipY + legLength, z: 0, visibility: 0.4 };
  const ra: PoseLandmark = { x: centerX + halfH * 0.9, y: hipY + legLength, z: 0, visibility: 0.4 };
  const nose: PoseLandmark = { x: centerX, y: shoulderY - shoulderWidth * 0.42, z: -0.08, visibility: 0.8 };

  return {
    valid: true,
    isManualFallback: true,
    confidence: 0,
    leftShoulder: ls,
    rightShoulder: rs,
    leftHip: lh,
    rightHip: rh,
    leftElbow: le,
    rightElbow: re,
    leftWrist: lw,
    rightWrist: rw,
    leftKnee: lk,
    rightKnee: rk,
    leftAnkle: la,
    rightAnkle: ra,
    nose,
    shoulderMidX: centerX,
    shoulderMidY: shoulderY,
    hipMidX: centerX,
    hipMidY: hipY,
    torsoMidX: centerX,
    torsoMidY: (shoulderY + hipY) * 0.5,
    shoulderWidth,
    hipWidth: halfH * 2,
    torsoLength,
    legLength,
    shoulderRollRad: 0,
    torsoYaw: 0,
    lateralVelocity: 0,
    facing: "front",
    leftArmInFront: false,
    rightArmInFront: false,
    visibleLandmarksCount: 0,
  };
}

export class PoseSmoother {
  private prev: PoseLandmark[] | null = null;
  private prevCenterX = 0.5;
  private smoothedVel = 0;

  reset() {
    this.prev = null;
    this.prevCenterX = 0.5;
    this.smoothedVel = 0;
  }

  /**
   * Adaptive exponential smoother (velocity-responsive like a light One-Euro filter):
   * calm when still, snappy when user moves quickly.
   */
  smooth(
    rawLandmarks: PoseLandmark[],
    mirrorX: boolean
  ): SmoothedBodyGeometry | null {
    if (!rawLandmarks || rawLandmarks.length < 29) return null;

    const mirrored: PoseLandmark[] = rawLandmarks.map((lm) => ({
      x: mirrorX ? 1 - lm.x : lm.x,
      y: lm.y,
      z: lm.z,
      visibility: lm.visibility ?? 1,
    }));

    if (!this.prev || this.prev.length !== mirrored.length) {
      this.prev = mirrored.map((p) => ({ ...p }));
    } else {
      for (let i = 0; i < mirrored.length; i++) {
        const cur = mirrored[i];
        const old = this.prev[i];
        const dist = Math.hypot(cur.x - old.x, cur.y - old.y);
        const alpha = Math.min(0.76, Math.max(0.28, 0.28 + dist * 6.5));
        old.x = old.x + (cur.x - old.x) * alpha;
        old.y = old.y + (cur.y - old.y) * alpha;
        old.z = old.z + (cur.z - old.z) * alpha;
        old.visibility = cur.visibility;
      }
    }

    const lm = this.prev;
    const ls = lm[MP.LEFT_SHOULDER];
    const rs = lm[MP.RIGHT_SHOULDER];
    const lh = lm[MP.LEFT_HIP];
    const rh = lm[MP.RIGHT_HIP];
    const nose = lm[MP.NOSE];

    const shoulderConf = ((ls.visibility ?? 0) + (rs.visibility ?? 0)) / 2;
    if (shoulderConf < 0.22) {
      return null;
    }

    const shoulderMidX = (ls.x + rs.x) * 0.5;
    const shoulderMidY = (ls.y + rs.y) * 0.5;
    const shoulderWidth = Math.max(0.06, Math.hypot(rs.x - ls.x, rs.y - ls.y));

    // If hips are below camera frame (common on laptop webcams), synthesize anatomically natural hips
    const hipsVisible =
      (lh.visibility ?? 0) > 0.3 &&
      (rh.visibility ?? 0) > 0.3 &&
      lh.y < 1.12 &&
      rh.y < 1.12;

    const effectiveLH: PoseLandmark = hipsVisible
      ? lh
      : {
          x: ls.x * 0.85 + shoulderMidX * 0.15,
          y: shoulderMidY + shoulderWidth * 1.48,
          z: ls.z,
          visibility: 0.4,
        };
    const effectiveRH: PoseLandmark = hipsVisible
      ? rh
      : {
          x: rs.x * 0.85 + shoulderMidX * 0.15,
          y: shoulderMidY + shoulderWidth * 1.48,
          z: rs.z,
          visibility: 0.4,
        };

    const hipMidX = (effectiveLH.x + effectiveRH.x) * 0.5;
    const hipMidY = (effectiveLH.y + effectiveRH.y) * 0.5;
    const hipWidth = Math.max(
      shoulderWidth * 0.68,
      Math.hypot(effectiveRH.x - effectiveLH.x, effectiveRH.y - effectiveLH.y)
    );
    const torsoLength = Math.max(
      shoulderWidth * 1.05,
      Math.hypot(hipMidX - shoulderMidX, hipMidY - shoulderMidY)
    );

    const lk = lm[MP.LEFT_KNEE];
    const rk = lm[MP.RIGHT_KNEE];
    const la = lm[MP.LEFT_ANKLE];
    const ra = lm[MP.RIGHT_ANKLE];

    const kneesVisible = (lk.visibility ?? 0) > 0.32 && (rk.visibility ?? 0) > 0.32;
    const anklesVisible = (la.visibility ?? 0) > 0.32 && (ra.visibility ?? 0) > 0.32;

    const legLength = anklesVisible
      ? Math.hypot((la.x + ra.x) * 0.5 - hipMidX, (la.y + ra.y) * 0.5 - hipMidY)
      : kneesVisible
      ? Math.hypot((lk.x + rk.x) * 0.5 - hipMidX, (lk.y + rk.y) * 0.5 - hipMidY) * 1.95
      : torsoLength * 1.55;

    const screenLeftS = ls.x < rs.x ? ls : rs;
    const screenRightS = ls.x < rs.x ? rs : ls;
    const shoulderRollRad = Math.atan2(
      screenRightS.y - screenLeftS.y,
      screenRightS.x - screenLeftS.x
    );

    const torsoYaw = Math.max(-1, Math.min(1, (rs.z - ls.z) * 2.4));

    // In MediaPipe, anatomical LEFT_SHOULDER is on the viewer's RIGHT when facing front (raw ls.x > rs.x).
    // After mirroring (x = 1 - x), mirrored ls.x < rs.x when facing front.
    const expectedFrontOrder = mirrorX ? ls.x < rs.x : ls.x > rs.x;
    const noseFacingFront =
      (nose.visibility ?? 0) > 0.4 && nose.z < (ls.z + rs.z) * 0.5 + 0.1;
    const facing: "front" | "back" =
      expectedFrontOrder || noseFacingFront ? "front" : "back";

    const torsoZ = (ls.z + rs.z + effectiveLH.z + effectiveRH.z) * 0.25;
    const le = lm[MP.LEFT_ELBOW];
    const re = lm[MP.RIGHT_ELBOW];
    const lw = lm[MP.LEFT_WRIST];
    const rw = lm[MP.RIGHT_WRIST];

    const leftArmInFront =
      ((lw.visibility ?? 0) > 0.35 && lw.z < torsoZ - 0.08) ||
      ((le.visibility ?? 0) > 0.35 && le.z < torsoZ - 0.06);
    const rightArmInFront =
      ((rw.visibility ?? 0) > 0.35 && rw.z < torsoZ - 0.08) ||
      ((re.visibility ?? 0) > 0.35 && re.z < torsoZ - 0.06);

    const rawVel = shoulderMidX - this.prevCenterX;
    this.prevCenterX = shoulderMidX;
    this.smoothedVel = this.smoothedVel * 0.78 + rawVel * 0.22;

    const visibleLandmarksCount = lm.filter((p) => (p.visibility ?? 0) > 0.35).length;
    const confidence = Math.min(
      0.99,
      shoulderConf * 0.65 +
        ((effectiveLH.visibility ?? 0.4) + (effectiveRH.visibility ?? 0.4)) * 0.175
    );

    return {
      valid: true,
      isManualFallback: false,
      confidence,
      leftShoulder: ls,
      rightShoulder: rs,
      leftHip: effectiveLH,
      rightHip: effectiveRH,
      leftElbow: le,
      rightElbow: re,
      leftWrist: lw,
      rightWrist: rw,
      leftKnee: lk,
      rightKnee: rk,
      leftAnkle: la,
      rightAnkle: ra,
      nose,
      shoulderMidX,
      shoulderMidY,
      hipMidX,
      hipMidY,
      torsoMidX: (shoulderMidX + hipMidX) * 0.5,
      torsoMidY: (shoulderMidY + hipMidY) * 0.5,
      shoulderWidth,
      hipWidth,
      torsoLength,
      legLength,
      shoulderRollRad,
      torsoYaw,
      lateralVelocity: this.smoothedVel,
      facing,
      leftArmInFront,
      rightArmInFront,
      visibleLandmarksCount,
    };
  }
}
