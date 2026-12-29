/**
 * Unified collision detection and easy balancing challenges.
 * Resolves exact AABB interactions between:
 *   1. Player <-> Conveyor belts (physical belt carry drift)
 *   2. Player <-> Terrace loads (separation + realistic push momentum)
 *   3. Load   <-> Load (overlap resolution + gentle elastic bounce)
 *   4. Load   <-> Solid deck crates/boundaries
 */
class CollisionSystem {
  constructor(config) {
    this.config = config;
    this.reset();
  }

  reset() {
    this.stats = {
      playerLoadContacts: 0,
      loadLoadContacts: 0,
      loadCrateContacts: 0,
      playerOnConveyor: false,
    };

    // Three gentle beginner-friendly balancing challenges
    this.challenges = [
      { id: "balance-3s", label: "Balance sluice for 3s", done: false },
      { id: "reverse-belt", label: "Activate 3× to reverse belts", done: false },
      { id: "conveyor-load", label: "Move a load onto a conveyor", done: false },
    ];
    this.toastText = "";
    this.toastTimer = 0;
  }

  static intersects(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  getCompletedCount() {
    let n = 0;
    for (let i = 0; i < this.challenges.length; i += 1) {
      if (this.challenges[i].done) {
        n += 1;
      }
    }
    return n;
  }

  getActiveChallenge() {
    for (let i = 0; i < this.challenges.length; i += 1) {
      if (!this.challenges[i].done) {
        return this.challenges[i];
      }
    }
    return null;
  }

  completeChallenge(id) {
    const ch = this.challenges.find((c) => c.id === id);
    if (!ch || ch.done) {
      return;
    }
    ch.done = true;
    this.toastText = `✓ ${ch.label}`;
    this.toastTimer = 2.6;
  }

  /**
   * Run all accurate collision passes and update easy challenge checkpoints.
   */
  update(dt, state) {
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
    }

    const { player, loadManager, conveyorSystem, colliders, inclinometer, waterSystem } = state;

    if (player && conveyorSystem) {
      this.resolvePlayerConveyor(dt, player, conveyorSystem);
    }

    if (loadManager && colliders) {
      this.resolveLoadCrates(loadManager, colliders);
    }

    if (loadManager) {
      this.resolveLoadLoad(loadManager);
    }

    if (player && loadManager) {
      this.resolvePlayerLoads(player, loadManager);
    }

    this.updateChallenges(inclinometer, conveyorSystem, loadManager, waterSystem);
  }

  /**
   * Apply physical belt drift when the player stands on a running conveyor belt.
   */
  resolvePlayerConveyor(dt, player, conveyorSystem) {
    this.stats.playerOnConveyor = false;
    if (player.surfaceType !== "platform" || !player.currentSurface) {
      return;
    }

    const surf = player.currentSurface;
    if (surf.kind !== "conveyor") {
      return;
    }

    this.stats.playerOnConveyor = true;
    const beltVel = conveyorSystem.getBeltVelocityAt(surf.id);
    if (beltVel !== 0) {
      // Carry the player gently with the belt while allowing them to walk against it
      player.x += beltVel * 0.55 * dt;
      player.x = Math.max(surf.x1 - player.width * 0.25, Math.min(surf.x2 - player.width * 0.75, player.x));
    }
  }

  /**
   * Exact AABB collisions between the player and terrace loads.
   */
  resolvePlayerLoads(player, loadManager) {
    const pBox = player.getBounds();
    const loads = loadManager.loads;

    for (let i = 0; i < loads.length; i += 1) {
      const load = loads[i];
      if (load.mode === "falling") {
        continue;
      }

      const lBox = loadManager.getLoadBounds(load);
      if (!CollisionSystem.intersects(pBox, lBox)) {
        continue;
      }

      const pCx = pBox.x + pBox.width * 0.5;
      const lCx = lBox.x + lBox.width * 0.5;
      const overlapX = (pBox.width + lBox.width) * 0.5 - Math.abs(pCx - lCx);

      if (overlapX <= 0) {
        continue;
      }

      const pushDir = pCx <= lCx ? 1 : -1;
      // Separate load cleanly so characters and crates do not clip into each other
      load.x += pushDir * overlapX * 0.75;
      player.x -= pushDir * overlapX * 0.25;

      // Transfer horizontal push momentum
      const pushSpeed = Math.max(Math.abs(player.vx) * 0.85, 85);
      if (Math.sign(player.vx) === pushDir || Math.abs(load.vx) < 20) {
        load.vx = pushDir * Math.min(this.config.TERRACE_LOADS.MAX_SPEED, pushSpeed);
      }

      this.stats.playerLoadContacts += 1;
    }
  }

  /**
   * Resolve load-to-load overlaps with gentle elastic momentum exchange.
   */
  resolveLoadLoad(loadManager) {
    const loads = loadManager.loads;
    const restitution = 0.35;

    for (let i = 0; i < loads.length; i += 1) {
      const a = loads[i];
      if (a.mode === "falling") {
        continue;
      }
      const boxA = loadManager.getLoadBounds(a);

      for (let j = i + 1; j < loads.length; j += 1) {
        const b = loads[j];
        if (b.mode === "falling") {
          continue;
        }
        const boxB = loadManager.getLoadBounds(b);

        if (!CollisionSystem.intersects(boxA, boxB)) {
          continue;
        }

        const dir = a.x <= b.x ? 1 : -1;
        const overlapX = (boxA.width + boxB.width) * 0.5 - Math.abs(a.x - b.x);
        if (overlapX <= 0) {
          continue;
        }

        // Symmetric separation
        a.x -= dir * overlapX * 0.5;
        b.x += dir * overlapX * 0.5;

        // Relative velocity along X
        const relVx = b.vx - a.vx;
        if (relVx * dir < 0) {
          const impulse = (-(1 + restitution) * relVx) * 0.5;
          a.vx -= impulse;
          b.vx += impulse;
        }

        this.stats.loadLoadContacts += 1;
      }
    }
  }

  /**
   * Resolve loads on the Main Deck against solid wooden crate AABBs.
   */
  resolveLoadCrates(loadManager, colliders) {
    const loads = loadManager.loads;

    for (let i = 0; i < loads.length; i += 1) {
      const load = loads[i];
      if (load.mode !== "platform" || load.surfaceId !== "main-deck") {
        continue;
      }

      const lBox = loadManager.getLoadBounds(load);
      for (let j = 0; j < colliders.length; j += 1) {
        const cBox = colliders[j];
        if (!CollisionSystem.intersects(lBox, cBox)) {
          continue;
        }

        if (load.x < cBox.x + cBox.width * 0.5) {
          load.x = cBox.x - lBox.width * 0.5;
          load.vx = -Math.abs(load.vx) * 0.35;
        } else {
          load.x = cBox.x + cBox.width + lBox.width * 0.5;
          load.vx = Math.abs(load.vx) * 0.35;
        }
        this.stats.loadCrateContacts += 1;
      }
    }
  }

  updateChallenges(inclinometer, conveyorSystem, loadManager, waterSystem) {
    if (inclinometer && inclinometer.balanceStreak >= 3.0) {
      this.completeChallenge("balance-3s");
    }
    if (inclinometer && inclinometer.balanceStreak >= 5.0) {
      this.completeChallenge("balance-5s");
    }

    if (conveyorSystem && conveyorSystem.reverseCount >= 1) {
      this.completeChallenge("reverse-belt");
    }

    if (loadManager && (!waterSystem || waterSystem.hazardHits < 3)) {
      const onBelt = loadManager.loads.some(
        (l) => l.mode === "platform" && (l.surfaceId === "belt-lower" || l.surfaceId === "belt-upper")
      );
      if (onBelt) {
        this.completeChallenge("conveyor-load");
      }

      const inWestTarget = loadManager.loads.some(
        (l) => l.mode === "platform" && l.surfaceId === "left-t1" && l.x <= 185
      );
      if (inWestTarget) {
        this.completeChallenge("west-target");
      }

      const inEastTarget = loadManager.loads.some(
        (l) => l.mode === "platform" && l.surfaceId === "right-t1" && l.x >= 775
      );
      if (inEastTarget) {
        this.completeChallenge("east-target");
      }
    }
  }

  /**
   * Draw the compact challenge tracker pill, 3-step checkpoints,
   * world-space visual indicator for the current step, and completion toast.
   */
  drawOverlay(ctx, w, time = 0) {
    const active = this.getActiveChallenge();
    const doneCount = this.getCompletedCount();
    const total = this.challenges.length;

    ctx.save();
    // 1. In-world pulsing visual indicator guiding the player to the active step
    if (active) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 4.5);
      ctx.save();
      ctx.strokeStyle = `rgba(245, 200, 91, ${pulse})`;
      ctx.fillStyle = `rgba(245, 200, 91, ${0.75 + pulse * 0.25})`;
      ctx.lineWidth = 2;
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = "center";

      if (active.id === "balance-3s" || active.id === "balance-5s") {
        // Ring + hint arrow above the inclinometer dial
        ctx.beginPath();
        ctx.arc(480, 356, 52 + pulse * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillText("▼ BALANCE HERE (Q / E)", 480, 294 - pulse * 3);
      } else if (active.id === "reverse-belt") {
        // Beacon above the 3-pip activation counter
        ctx.beginPath();
        ctx.roundRect(444, 400, 72, 22, 10);
        ctx.stroke();
        ctx.fillText("▲ PRESS F 3×", 480, 434 + pulse * 2);
      } else if (active.id === "conveyor-load") {
        // Target zone highlight on the Lower Conveyor
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.roundRect(352, 340, 256, 32, 6);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillText("▼ LOWER CONVEYOR TARGET ▼", 480, 333 - pulse * 3);
      } else if (active.id === "west-target") {
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.roundRect(46, 330, 140, 32, 6);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillText("▼ WEST TARGET ▼", 116, 323 - pulse * 3);
      } else if (active.id === "east-target") {
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.roundRect(774, 330, 140, 32, 6);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillText("▼ EAST TARGET ▼", 844, 323 - pulse * 3);
      }
      ctx.restore();
    }

    // 2. Top-center goal pill
    const prefix = this.levelTitle ? `${this.levelTitle} · ` : "";
    const label = active
      ? `${prefix}${doneCount}/${total} — ${active.label}`
      : `${prefix}COMPLETE! (${total}/${total}) — Press R to replay`;

    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const textW = ctx.measureText(label).width;
    const pillW = textW + 22;
    const px = w / 2 - pillW / 2;
    const py = 42;

    ctx.fillStyle = "rgba(12, 24, 28, 0.78)";
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, 20, 10);
    ctx.fill();
    ctx.strokeStyle = active ? "rgba(111, 199, 216, 0.45)" : "rgba(126, 231, 135, 0.75)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = active ? "#e6f1f5" : "#7ee787";
    ctx.textAlign = "center";
    ctx.fillText(label, w / 2, py + 13.5);

    // 3. Visual checkpoint dots beneath the goal pill
    const dotGap = 22;
    const dotY = py + 31;
    ctx.strokeStyle = "rgba(140, 168, 174, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2 - dotGap, dotY);
    ctx.lineTo(w / 2 + dotGap, dotY);
    ctx.stroke();

    for (let i = 0; i < total; i += 1) {
      const ch = this.challenges[i];
      const dx = w / 2 + (i - 1) * dotGap;
      const isCurrent = active && active.id === ch.id;
      ctx.fillStyle = ch.done ? "#7ee787" : isCurrent ? "#f5c85b" : "rgba(140, 168, 174, 0.45)";
      ctx.beginPath();
      ctx.arc(dx, dotY, isCurrent ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.toastTimer > 0 && this.toastText) {
      const alpha = Math.min(1, this.toastTimer / 0.5);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#7ee787";
      ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(this.toastText, w / 2, dotY + 20);
    }

    ctx.restore();
  }
}
