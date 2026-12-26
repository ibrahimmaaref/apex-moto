export interface GamepadState {
  connected: boolean;
  name: string;
  steer: number; // -1..1
  throttle: number; // 0..1
  brake: number; // 0..1
  wheelie: boolean;
  hornPressed: boolean; // edge-triggered
  cameraPressed: boolean; // edge-triggered
  pausePressed: boolean; // edge-triggered
  confirmPressed: boolean; // edge-triggered (Cross / A)
  backPressed: boolean; // edge-triggered (Circle / B)
}

function applyDeadzone(value: number, dz = 0.14): number {
  const abs = Math.abs(value);
  if (abs <= dz) return 0;
  const normalized = (abs - dz) / (1 - dz);
  // Subtle exponential curve for precise micro-steering at 300+ km/h
  return Math.sign(value) * Math.pow(normalized, 1.35);
}

function normalizeTrigger(raw: number, isNonStandardAxis = false): number {
  if (isNonStandardAxis) {
    // Some non-standard DirectInput drivers report triggers as -1 (released) .. +1 (pressed)
    return Math.max(0, Math.min(1, (raw + 1) * 0.5));
  }
  return Math.max(0, Math.min(1, raw));
}

function getButtonVal(gp: Gamepad, index: number): number {
  const b = gp.buttons[index];
  if (!b) return 0;
  return typeof b.value === 'number' ? b.value : b.pressed ? 1 : 0;
}

function isButtonDown(gp: Gamepad, index: number): boolean {
  const b = gp.buttons[index];
  return Boolean(b && (b.pressed || b.value > 0.45));
}

export class GamepadManager {
  private prevHorn = false;
  private prevCamera = false;
  private prevPause = false;
  private prevConfirm = false;
  private prevBack = false;
  private activeIndex: number | null = null;
  private activeName = '';

  public poll(): GamepadState {
    const empty: GamepadState = {
      connected: false,
      name: '',
      steer: 0,
      throttle: 0,
      brake: 0,
      wheelie: false,
      hornPressed: false,
      cameraPressed: false,
      pausePressed: false,
      confirmPressed: false,
      backPressed: false,
    };

    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return empty;
    }

    const pads = navigator.getGamepads();
    let gp: Gamepad | null = null;

    // Prefer already-active gamepad, otherwise pick first connected one
    if (this.activeIndex !== null && pads[this.activeIndex]?.connected) {
      gp = pads[this.activeIndex];
    } else {
      for (let i = 0; i < pads.length; i++) {
        const candidate = pads[i];
        if (candidate && candidate.connected) {
          gp = candidate;
          this.activeIndex = i;
          this.activeName = this.formatName(candidate.id);
          break;
        }
      }
    }

    if (!gp) {
      this.activeIndex = null;
      this.activeName = '';
      this.prevHorn = false;
      this.prevCamera = false;
      this.prevPause = false;
      this.prevConfirm = false;
      this.prevBack = false;
      return empty;
    }

    const isStandard = gp.mapping === 'standard';
    const isSony = /dualshock|dualsense|sony|054c|wireless controller|ps4|ps5/i.test(gp.id);

    // Steering: Left Stick X (always axes[0]) or D-Pad Left/Right
    let steer = applyDeadzone(gp.axes[0] ?? 0, 0.13);

    // D-Pad fallback (Standard mapping buttons 14/15; some generic pads use axis 9 hat switch)
    if (isStandard) {
      if (isButtonDown(gp, 14)) steer = -1;
      else if (isButtonDown(gp, 15)) steer = 1;
    } else if (gp.axes.length > 9 && Math.abs(gp.axes[9]) <= 1.05) {
      const hat = gp.axes[9];
      if (hat > 0.5 && hat < 0.9) steer = -1; // Left
      else if (hat > -0.7 && hat < -0.2) steer = 1; // Right
    }

    // Throttle: R2/RT (btn 7) or Cross/A (btn 0) or D-Pad Up (btn 12)
    let throttle = getButtonVal(gp, 7);
    if (isButtonDown(gp, 0) || (isStandard && isButtonDown(gp, 12))) {
      throttle = 1;
    }
    // Non-standard Sony/DirectInput trigger axis fallback
    if (!isStandard && isSony && throttle < 0.05 && gp.axes.length >= 5) {
      throttle = Math.max(throttle, normalizeTrigger(gp.axes[4] ?? -1, true));
    }

    // Brake: L2/LT (btn 6) or Square/X (btn 2 on standard, btn 0 on some non-standard) or D-Pad Down (btn 13)
    let brake = getButtonVal(gp, 6);
    if (isStandard && (isButtonDown(gp, 2) || isButtonDown(gp, 13))) {
      brake = 1;
    }
    if (!isStandard && isSony && brake < 0.05 && gp.axes.length >= 4) {
      brake = Math.max(brake, normalizeTrigger(gp.axes[3] ?? -1, true));
    }

    // Wheelie: L1/LB (btn 4) or R1/RB (btn 5)
    const wheelie = isButtonDown(gp, 4) || isButtonDown(gp, 5);

    // Action buttons (with edge detection so holding doesn't rapid-fire)
    const hornDown = isButtonDown(gp, 1) || isButtonDown(gp, 10) || isButtonDown(gp, 11); // Circle/B or L3/R3
    const cameraDown = isButtonDown(gp, 3); // Triangle / Y
    const pauseDown = isButtonDown(gp, 9) || (!isStandard && isButtonDown(gp, 8)); // Options / Start
    const confirmDown = isButtonDown(gp, 0); // Cross / A
    const backDown = isButtonDown(gp, 1); // Circle / B

    const state: GamepadState = {
      connected: true,
      name: this.activeName || this.formatName(gp.id),
      steer,
      throttle,
      brake,
      wheelie,
      hornPressed: hornDown && !this.prevHorn,
      cameraPressed: cameraDown && !this.prevCamera,
      pausePressed: pauseDown && !this.prevPause,
      confirmPressed: confirmDown && !this.prevConfirm,
      backPressed: backDown && !this.prevBack,
    };

    this.prevHorn = hornDown;
    this.prevCamera = cameraDown;
    this.prevPause = pauseDown;
    this.prevConfirm = confirmDown;
    this.prevBack = backDown;

    return state;
  }

  public rumble(weakMagnitude: number, strongMagnitude: number, durationMs: number): void {
    if (this.activeIndex === null || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const gp = navigator.getGamepads()[this.activeIndex];
    if (!gp) return;
    const actuator = (gp as Gamepad & {
      vibrationActuator?: {
        playEffect?: (type: string, params: { startDelay: number; duration: number; weakMagnitude: number; strongMagnitude: number }) => Promise<unknown>;
      };
    }).vibrationActuator;
    if (actuator?.playEffect) {
      actuator
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: Math.min(1, Math.max(0, weakMagnitude)),
          strongMagnitude: Math.min(1, Math.max(0, strongMagnitude)),
        })
        .catch(() => {
          // Ignore unsupported browser rumble policies
        });
    }
  }

  private formatName(rawId: string): string {
    if (!rawId) return 'Gamepad';
    if (/054c.*09cc|054c.*05c4|dualshock|ps4/i.test(rawId)) return 'PS4 DualShock 4';
    if (/054c.*0ce6|dualsense|ps5/i.test(rawId)) return 'PS5 DualSense';
    if (/045e|xbox/i.test(rawId)) return 'Xbox Controller';
    if (/057e|pro controller|switch/i.test(rawId)) return 'Switch Pro Controller';
    if (/8bitdo/i.test(rawId)) return '8BitDo Controller';
    // Strip ugly USB vendor/product suffixes like "(STANDARD GAMEPAD Vendor: xxxx Product: xxxx)"
    const cleaned = rawId.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    return cleaned.slice(0, 28) || 'Gamepad';
  }
}
