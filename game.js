// Copyright (c) 2026 Mohd Talha Jamal. All rights reserved.
// Stack Ten: touching numbers in a line that add up to 10 clear.
// Two modes: Pick (choose a column) and Falling (steer the number as it drops).
(() => {
  const COLS = 5, ROWS = 7, BAG = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9];
  // shared leaderboard address (a Google Apps Script). Empty: scores stay on this device.
  const BOARD_URL = "";
  const box = document.getElementById("game");
  box.hidden = false;
  box.innerHTML = `<div class="modes"><button type="button" id="pickMode">Pick</button><button type="button" id="fallMode">Falling</button></div>
    <div class="hud"><span>Score <b id="score">0</b></span><span>Next <b id="next" class="tile"></b></span><span>Best <b id="best"></b></span></div>
    <div id="board"></div>
    <div class="pad" id="pad" hidden><button type="button" id="left" aria-label="Move left">◀</button><button type="button" id="down" aria-label="Drop">▼</button><button type="button" id="right" aria-label="Move right">▶</button></div>
    <p class="status" id="msg" role="status"></p><div class="save" id="save" hidden><input id="who" maxlength="12" placeholder="Your name" aria-label="Your name"><button type="button" id="keep">Save score</button></div>
    <div class="controls"><button class="btn" id="pause" type="button">Pause</button><button class="btn" id="again" type="button">Restart</button></div>
    <h4 class="lbh" id="lbTitle"></h4><ol class="lb" id="lb"></ol>`;
  const $ = (id) => document.getElementById(id);
  let mode = "pick", cols, next, score, shown, busy, over, paused, said, piece, game = 0, timer;
  const bestKey = () => (mode === "pick" ? "stackTen" : "stackTenFall");
  const best = () => { try { return +localStorage.getItem(bestKey()) || 0; } catch { return 0; } };
  const pick = () => BAG[Math.floor(Math.random() * BAG.length)];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let visible = true;
  new IntersectionObserver(([x]) => (visible = x.isIntersecting)).observe(box);

  const buttons = Array.from({ length: COLS }, (_, c) => {
    const b = document.createElement("button");
    b.type = "button";
    for (let r = 0; r < ROWS; r++) b.append(document.createElement("i"));
    b.onclick = () => { if (!paused) mode === "pick" ? drop(c) : slam(c); };
    $("board").append(b);
    return b;
  });

  const paint = (gone = new Set()) => {
    buttons.forEach((b, c) => {
      [...b.children].forEach((cell, i) => {
        const r = ROWS - 1 - i, v = cols[c][r] || (piece && piece.c === c && piece.r === r && piece.v);
        cell.textContent = v || "";
        cell.className = v ? `tile n${v}${gone.has(c + "," + r) ? " gone" : ""}` : "";
      });
      b.setAttribute("aria-label", `Column ${c + 1}: ${cols[c].join(", ") || "empty"}`);
    });
    $("score").textContent = shown;
    $("best").textContent = best();
    $("next").textContent = next;
    $("next").className = `tile n${next}`;
  };

  // leaderboard: top five for the current mode
  const saved = (m) => { try { return JSON.parse(localStorage.getItem("stackTenTop_" + m)) || []; } catch { return []; } };
  const showBoard = async () => {
    const m = mode;
    let list = saved(m), shared = false;
    if (BOARD_URL) {
      try {
        const res = await (await fetch(`${BOARD_URL}?mode=${m}`)).json();
        if (res.ok) [list, shared] = [res.top, true];
      } catch {}
    }
    if (m !== mode) return;
    const name = m === "pick" ? "Pick" : "Falling";
    $("lbTitle").textContent = shared ? `Leaderboard · ${name}` : `Your best games · ${name}`;
    const row = (who, points) => {
      const li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("b");
      a.textContent = who;
      b.textContent = points;
      li.append(a, b);
      return li;
    };
    $("lb").replaceChildren(...(list.length ? list.slice(0, 5).map((x) => row(x.name, x.score)) : [row("No scores yet. Finish a game.", "")]));
  };
  const keep = async () => {
    const entry = { name: $("who").value.trim() || "Player", score };
    $("save").hidden = true;
    const top = [...saved(mode), entry].sort((a, b) => b.score - a.score).slice(0, 5);
    try { localStorage.setItem("stackTenTop_" + mode, JSON.stringify(top)); } catch {}
    if (BOARD_URL) {
      try { await fetch(BOARD_URL, { method: "POST", body: new URLSearchParams({ ...entry, mode }) }); } catch {}
    }
    showBoard();
  };

  // every run of neighbours, across or up, whose sum is exactly 10
  const matches = () => {
    const found = new Set();
    found.runs = [];
    for (const [dc, dr] of [[1, 0], [0, 1]])
      for (let c = 0; c < COLS; c++)
        for (let r = 0; r < ROWS; r++) {
          let sum = 0;
          const run = [];
          for (let x = c, y = r; x < COLS && y < ROWS && cols[x][y] && sum < 10; x += dc, y += dr) {
            sum += cols[x][y];
            run.push(x + "," + y);
          }
          if (sum === 10) {
            found.runs.push(run);
            run.forEach((k) => found.add(k));
          }
        }
    return found;
  };

  // each ten shows as a big "10" that breaks into stardust and flies into the score
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const centre = (node) => {
    const r = node.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2, r.width];
  };
  const spark = (css) => {
    const node = document.createElement("span");
    node.setAttribute("aria-hidden", "true");
    node.style.cssText = "position:fixed;left:0;top:0;z-index:50;pointer-events:none;" + css;
    document.body.append(node);
    return node;
  };
  const stardust = (gone) => {
    const total = score, mine = game;
    const arrive = () => {
      if (mine !== game) return;
      shown = Math.max(shown, total);
      $("score").textContent = shown;
      $("score").animate([{ transform: "scale(1)" }, { transform: "scale(1.7)", color: "#f5a623" }, { transform: "scale(1)" }], 350);
    };
    $("score").style.display = "inline-block";
    if (calm) return arrive();
    const each = Math.min(36, Math.ceil(120 / gone.runs.length));
    for (const run of gone.runs) {
      const cells = run.map((key) => {
        const [c, r] = key.split(",").map(Number);
        return buttons[c].children[ROWS - 1 - r];
      });
      const spots = cells.map(centre);
      const x = spots.reduce((a, p) => a + p[0], 0) / spots.length;
      const y = spots.reduce((a, p) => a + p[1], 0) / spots.length;
      const width = spots[0][2];
      const colours = cells.map((cell) => getComputedStyle(cell).backgroundColor);
      const ten = spark(`font:900 ${width}px/1 Manrope,system-ui,sans-serif;color:#ffd83d;-webkit-text-stroke:2px #111;text-shadow:0 0 18px #ffb300`);
      ten.textContent = "10";
      const put = (scale) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${scale})`;
      ten.animate([
        { transform: put(0.2), opacity: 0 },
        { transform: put(1.35), opacity: 1, offset: 0.3 },
        { transform: put(1), opacity: 1, offset: 0.45 },
        { transform: put(1.1), opacity: 1, offset: 0.8 },
        { transform: put(1.8), opacity: 0 },
      ], { duration: 650, fill: "forwards" }).onfinish = () => ten.remove();
      setTimeout(() => {
        if (mine !== game) return;
        const [tx, ty] = centre($("score"));
        for (let i = 0; i < each; i++) {
          const size = 5 + Math.random() * 9, colour = colours[i % colours.length];
          const star = spark(`width:${size}px;height:${size}px;background:${i % 3 ? "#ffc83d" : colour};filter:drop-shadow(0 0 4px ${colour});clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%)`);
          const sx = x + (Math.random() - 0.5) * width, sy = y + (Math.random() - 0.5) * width * 0.7;
          const angle = Math.random() * 6.283, reach = width * (0.4 + Math.random() * 0.9);
          const at = (px, py, scale, turn) => `translate(${px - size / 2}px,${py - size / 2}px) scale(${scale}) rotate(${turn}deg)`;
          star.animate([
            { transform: at(sx, sy, 0.6, 0), opacity: 1 },
            { transform: at(sx + Math.cos(angle) * reach, sy + Math.sin(angle) * reach, 1.5, 120), opacity: 1, offset: 0.35 },
            { transform: at(tx, ty, 0.35, 360), opacity: 0.85 },
          ], { duration: 600 + Math.random() * 350, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" }).onfinish = () => star.remove();
        }
      }, 450);
    }
    setTimeout(arrive, 1150);
  };

  // add a number to a column, then clear every ten it makes
  async function land(c, value) {
    busy = true;
    const mine = game;
    cols[c].push(value);
    paint();
    for (let chain = 1, gone = matches(); gone.size; chain++, gone = matches()) {
      score += gone.size * 10 * chain;
      paint(gone);
      stardust(gone);
      $("msg").textContent = chain > 1 ? `Chain x${chain}!` : "Ten!";
      await wait(320);
      if (mine !== game) return;
      cols = cols.map((col, x) => col.filter((_, y) => !gone.has(x + "," + y)));
      paint();
    }
    if (score > best()) {
      try { localStorage.setItem(bestKey(), score); } catch {}
      paint();
    }
    over = cols.every((col) => col.length >= ROWS);
    if (over) {
      $("msg").textContent = `Board full. You scored ${score}.`;
      $("save").hidden = !score;
    }
    busy = false;
  }

  function drop(c) {
    if (busy || over || paused || cols[c].length >= ROWS) return;
    const value = next;
    next = pick();
    land(c, value);
  }

  // falling mode
  const openCols = () => [0, 1, 2, 3, 4].filter((x) => cols[x].length < ROWS);
  // columns where this number would make no ten if nobody steers it
  const quietCols = (v) => openCols().filter((x) => {
    cols[x].push(v);
    const tens = matches().size;
    cols[x].pop();
    return !tens;
  });
  const any = (list) => list[Math.floor(Math.random() * list.length)];
  const spawn = () => {
    const open = openCols();
    if (!open.length) return;
    const quiet = quietCols(next);
    piece = { c: any(quiet.length ? quiet : open), r: ROWS - 1, v: next };
    // the following number must also have a quiet place, so an untouched game can't play itself
    cols[piece.c].push(piece.v);
    const calm = BAG.filter((v) => quietCols(v).length);
    cols[piece.c].pop();
    next = calm.length ? any(calm) : pick();
    paint();
  };
  const settle = () => {
    const { c, v } = piece;
    piece = null;
    land(c, v);
  };
  const step = () => {
    if (mode !== "fall" || busy || over || paused || !visible || document.hidden) return;
    if (!piece) return spawn();
    if (piece.r <= cols[piece.c].length) return settle();
    piece.r--;
    paint();
  };
  // the falling number can't pass through a column that is already taller than it
  const move = (to) => {
    if (!piece || busy || paused || to < 0 || to >= COLS) return false;
    for (let x = piece.c; x !== to; ) {
      x += Math.sign(to - x);
      if (cols[x].length > piece.r) return false;
    }
    piece.c = to;
    paint();
    return true;
  };
  const slam = (c = piece?.c) => {
    if (piece && !busy && move(c)) settle();
  };

  const pause = (on) => {
    if (on === paused || (on && over)) return;
    paused = on;
    if (on) said = $("msg").textContent;
    $("msg").textContent = on ? "Paused. Press Resume to carry on." : said;
    $("pause").textContent = on ? "Resume" : "Pause";
    $("board").style.opacity = on ? 0.35 : "";
  };

  const reset = () => {
    pause(false);
    game++;
    clearInterval(timer);
    cols = Array.from({ length: COLS }, () => []);
    next = pick();
    score = shown = 0;
    piece = null;
    busy = over = false;
    $("pad").hidden = mode !== "fall";
    $("save").hidden = true;
    showBoard();
    for (const m of ["pick", "fall"]) $(m + "Mode").setAttribute("aria-pressed", mode === m);
    $("msg").textContent = mode === "pick" ? "Tap a column, or press 1 to 5." : "Steer with the arrows. Tap a column to drop there.";
    paint();
    if (mode === "fall") {
      // speeds up as the score grows
      const tick = () => { step(); timer = setTimeout(tick, Math.max(260, 750 - score)); };
      clearTimeout(timer);
      timer = setTimeout(tick, 500);
    }
  };
  $("pickMode").onclick = () => { mode = "pick"; reset(); };
  $("fallMode").onclick = () => { mode = "fall"; reset(); };
  $("left").onclick = () => piece && move(piece.c - 1);
  $("right").onclick = () => piece && move(piece.c + 1);
  $("down").onclick = () => slam();
  $("again").onclick = reset;
  $("pause").onclick = () => pause(!paused);
  $("keep").onclick = keep;
  addEventListener("keydown", (e) => {
    if (e.target.matches("input,textarea") || e.ctrlKey || e.metaKey || e.altKey || !visible) return;
    if (e.key === "p" || e.key === "P") return pause(!paused);
    const arrows = { ArrowLeft: "left", ArrowRight: "right", ArrowDown: "down" };
    if (mode === "fall" && arrows[e.key]) {
      e.preventDefault();
      $(arrows[e.key]).click();
    } else if (e.key >= "1" && e.key <= "5") buttons[e.key - 1].click();
  });
  reset();
  box.scrollIntoView({ block: "nearest" });
})();
