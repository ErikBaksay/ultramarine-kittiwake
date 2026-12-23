"use strict";

// Menus, readouts and messages. The game passes in what each control should do.
function createInterface(actions) {
  const $ = id => document.querySelector("#"+id);
  const body = document.body, state = profile.state;
  const panel = $("panel"), page = $("page");
  const cache = new Map();
  let tab = "drive", showroom = null, returnFocus = null, look = null;

  // Skip unchanged text so the readouts stay cheap.
  function text(id,value) {
    if (cache.get(id) === value) return;
    cache.set(id,value);
    $(id).textContent = value;
  }
  function flag(name,value) {
    if (cache.get("."+name) === value) return;
    cache.set("."+name,value);
    body.classList.toggle(name,value);
  }

  function toast(message,bad=false) {
    const item = document.createElement("div");
    item.className = bad ? "toast bad" : "toast";
    for (const [i,part] of message.split("*").entries()) {
      const node = document.createElement(i%2 ? "b" : "span");
      node.textContent = part;
      item.append(node);
    }
    const list = $("toasts");
    list.append(item);
    while (list.children.length > 3) list.firstChild.remove();
    item.onanimationend = () => item.remove();
  }
  function welcome(name) {
    const node = $("welcome");
    node.textContent = name;
    node.classList.remove("show");
    void node.offsetWidth;
    node.classList.add("show");
  }

  const el = (tag,props={},...children) => {
    const node = Object.assign(document.createElement(tag),props);
    node.append(...children);
    return node;
  };
  const row = (title,note,end,action) => {
    const node = el("button",{className:"row",onclick:() => { actions.tap(); action(); }},
      el("span",{},title,el("small",{textContent:note})));
    if (end) node.append(typeof end === "string" ? el("em",{textContent:end}) : end);
    return node;
  };
  const medal = place => el("i",{className:"medal "+(place ?? "")});
  const heading = value => el("h3",{textContent:value});
  const segments = (options,current,choose,after=refresh) => {
    const node = el("div",{className:"segments"});
    for (const [value,label] of options) {
      const button = el("button",{textContent:label,onclick:() => { actions.tap(); choose(value); after(); }});
      button.setAttribute("aria-pressed",String(value===current));
      node.append(button);
    }
    return node;
  };

  // The choices that matter most, each with a line on what the current one does.
  const onOff = [[true,"On"],[false,"Off"]];
  const change = field => value => { state[field] = value; profile.save(); actions.preferences(field); };
  const main = {
    time:["Light",[["auto","Changing"],["golden","Golden"],["dusk","Dusk"],["night","Night"]],{
      auto:"A full day and night passes as you drive.", golden:"Always low, warm sun.",
      dusk:"Always blue evening with lit windows.", night:"Always dark, with headlights and northern lights."}],
    help:["Driving",[[true,"Easy"],[false,"Full control"]],{
      true:"The car follows the road and slows for bends. You steer whenever you like.",
      false:"You steer, brake and slide by yourself."}],
    picture:["Graphics",[["auto","Automatic"],["sharp","Sharpest"],["smooth","Smoothest"]],{
      auto:"Adjusts itself to this device.", sharp:"Finest detail. Best on a fast device.",
      smooth:"Less detail and snow. Best if driving stutters, or to save battery."}]
  };
  const option = (field,after) => {
    const [name,options,notes] = main[field];
    return [heading(name),segments(options,state[field],change(field),after),el("p",{textContent:notes[state[field]]})];
  };
  const chosen = field => main[field][1].find(([value]) => value===state[field])[1];
  const touchOnly = matchMedia("(pointer:coarse)");

  let setupDone = null;
  function setup(done) {
    setupDone = done;
    panel.hidden = true;
    flag("paneled",true);
    $("setup").hidden = false;
    fillSetup();
    $("setup-go").focus({preventScroll:true});
  }
  function fillSetup() {
    const box = $("setup-options"), active = [...box.querySelectorAll("button")].indexOf(document.activeElement);
    // Touch always drives the easy way, so there is nothing to choose.
    box.replaceChildren(...["time",...(touchOnly.matches ? [] : ["help"]),"picture"].flatMap(field => option(field,fillSetup)));
    if (active>=0) box.querySelectorAll("button")[active].focus({preventScroll:true});
  }
  function closeSetup() {
    $("setup").hidden = true;
    flag("paneled",false);
  }
  $("setup-go").onclick = () => {
    actions.tap();
    state.ready = true;
    profile.save();
    closeSetup();
    setupDone();
  };

  // One small suggestion at a time, with a button that does what it says.
  const tipBox = $("tip"), [tipAction,tipClose] = tipBox.querySelectorAll("button");
  function tip(item) {
    tipBox.hidden = !item;
    if (!item) return;
    tipBox.querySelector("b").textContent = item.title;
    tipBox.querySelector("span").textContent = item.text;
    tipAction.replaceChildren(item.label,...(touchOnly.matches || !item.key ? [] : [el("kbd",{textContent:item.key})]));
    tipAction.onclick = () => { tipAction.blur(); tipBox.hidden = true; actions.tap(); item.action(); };
  }
  tipClose.onclick = () => { tipClose.blur(); tipBox.hidden = true; };

  const pages = {
    drive() {
      const {job,mode} = actions.status();
      if (mode === "test") return [heading("Test drive"),row("Resume","Back to the car","Esc",close),
        row("Back to the garage","End the test drive","G",actions.endTry)];
      const list = [heading("On the road")];
      if (mode !== "title") list.push(row("Resume","Back to the car","Esc",close));
      list.push(
        mode === "title" || mode === "trial"
          ? row("Free drive","No clock, no destination","",() => actions.start("free")) : "",
        job ? row("Hand back the parcel",`For ${job.stop.name}`,"P",() => { actions.dropPost(); close(); })
          : row("Take a parcel","Follow the gold arrows and stop in the ring","P",() => actions.start("post")),
        mode === "title" ? "" : row("Photo mode","Free camera, zoom and time of day","C",actions.photo),
        row("Timed runs","Five roads, a ghost and three medals each","T",() => open("runs")),
        row("Garage","Cars, paint and roof extras","G",() => open("garage")),
        row("Settings",`${chosen("time")} light, ${chosen("picture").toLowerCase()} graphics, ${state.help ? "easy driving" : "full control"}`,"",() => open("settings"))
      );
      if (mode !== "title") list.push(row("Title screen","Progress is saved as you go","",actions.quit));
      const medals = Object.values(state.medals).length;
      const facts = el("dl");
      for (const [name,value] of [["Parcels delivered",state.deliveries],["Best delivery streak",state.streak],
        ["Best slide chain",state.bestDrift.toLocaleString("en")],["Lanterns lit",`${actions.lanterns()} of ${actions.lanternTotal}`],
        ["Medals",`${medals} of ${actions.trials.events.length}`],["Kroner",state.kroner.toLocaleString("en")]]) {
        facts.append(el("dt",{textContent:name}),el("dd",{textContent:value}));
      }
      list.push(heading("Your winter"),facts);
      return list.filter(Boolean);
    },
    runs() {
      const {events,format} = actions.trials;
      return [heading("Timed runs"),el("p",{textContent:"The clock starts when you set off. Your best run comes along as a ghost."}),
        ...events.map(event => {
          const best = event.best?.at(-1);
          const node = row(event.name,event.place,best ? format(best) : `Gold ${event.medals[0]} s`,() => actions.start("trial",event.id));
          node.prepend(medal(best && actions.trials.medal(event,best)));
          return node;
        })];
    },
    garage() {
      showroom = el("canvas",{id:"showroom",width:880,height:380});
      const owns = (list,id) => state[list].includes(id);
      const wanted = [[cars,"car","cars"],[paints,"paint","paints"],[extras,"extra","extras"]]
        .filter(([,field,list]) => !owns(list,look[field])).map(([items,field,list]) => [items.find(item => item.id===look[field]),list]);
      const keep = () => { for (const field of ["car","paint","extra"]) state[field] = look[field]; profile.save(); };
      const show = () => { actions.repaint(); refresh(); };

      // Tapping only shows a thing on the stand. Buying is always its own button.
      const swatches = (items,field,list) => {
        const node = el("div",{className:items===cars ? "swatches models" : "swatches"});
        for (const item of items) {
          const note = item.id===state[field] ? items===cars ? "Driving" : "Fitted" : owns(list,item.id) ? "Owned" : item.price===null ? item.note : `${item.price} kr`;
          const button = el("button",{onclick:() => {
            actions.tap();
            look = {...look,[field]:item.id};
            if (owns("cars",look.car) && owns("paints",look.paint) && owns("extras",look.extra)) keep();
            show();
          }});
          if (items===paints) {
            const color = Array.isArray(item.color) ? `linear-gradient(90deg,${item.color})` : item.color ?? item.swatch;
            const chip = el("i");
            chip.style.background = color;
            button.append(chip);
          }
          button.append(el("span",{},item.name,el("small",{textContent:note})));
          if (items===cars) {
            button.prepend(actions.portrait(item,look.paint));
            button.append(el("small",{className:"trait",textContent:item.note}));
          }
          button.setAttribute("aria-pressed",String(item.id===look[field]));
          node.append(button);
        }
        return node;
      };

      const price = wanted.reduce((sum,[item]) => sum+item.price,0), locked = wanted.find(([item]) => item.price===null);
      const buy = el("button",{id:"buy",disabled:!wanted.length || Boolean(locked) || price>state.kroner,
        textContent:!wanted.length ? "Yours" : locked ? locked[0].note : price>state.kroner ? `${price} kr, ${price-state.kroner} to go` : `Buy for ${price} kr`,
        onclick:() => {
          state.kroner -= price;
          for (const [item,list] of wanted) state[list].push(item.id);
          actions.sound("bank");
          keep();
          show();
        }});
      const names = [cars.find(item => item.id===look.car).name,paints.find(item => item.id===look.paint).name,
        look.extra==="none" ? "" : extras.find(item => item.id===look.extra).name].filter(Boolean).join(", ");
      const stage = el("div",{id:"stage"},showroom,el("p",{textContent:names}),el("div",{},
        el("button",{id:"try",textContent:"Test drive, 30 s",onclick:() => { actions.tap(); actions.tryCar(look); }}),buy));
      return [stage,heading(`${state.kroner.toLocaleString("en")} kr to spend`),
        el("p",{textContent:"Tap anything to see it on the car. Earn kroner from parcels, slides, lanterns and medals."}),
        heading("Car"),swatches(cars,"car","cars"),
        heading("Paint"),swatches(paints,"paint","paints"),
        heading("Roof"),swatches(extras,"extra","extras")];
    },
    settings() {
      const rows = [
        ...option("time"),...option("help"),touchOnly.matches ? el("p",{textContent:"Driving by touch is always easy."}) : "",...option("picture"),
        heading("Sound"),segments(onOff,state.sound,change("sound")),
        heading("Music"),segments(onOff,state.music,change("music")),
        heading("Show driving limits"),segments(onOff,actions.bounds(),actions.setBounds),
        row("Show the tips again","Short suggestions while you drive","",() => { state.tips = []; profile.save(); close(); toast("Tips are back"); }),
        heading("Controls")
      ].filter(Boolean);
      const list = el("dl");
      for (const [name,value] of [["Touch","Hold to drive, drag to turn off"],["Drive","W A S D or arrows"],["Slide","Hold Space and steer"],["Horn","H"],["Back on the road","R"],
        ["Parcel","P"],["Timed runs","T"],["Garage","G"],["Map","M"],["Change the light","N"],["Photo mode","C"],["Driving limits","B"],
        ["Gamepad","Triggers, left stick, A to slide"]]) list.append(el("dt",{textContent:name}),el("dd",{textContent:value}));
      return [...rows,list];
    }
  };

  function refresh() {
    if (panel.hidden) return;
    if (tab==="garage" && !look) {
      const {car,paint,extra} = actions.trying() ?? state;
      look = {car,paint,extra};
      actions.repaint();
    }
    const top = page.scrollTop, active = [...page.querySelectorAll("button")].indexOf(document.activeElement);
    page.replaceChildren(...pages[tab]());
    page.scrollTop = top;
    if (active>=0) page.querySelectorAll("button")[active]?.focus({preventScroll:true});
    for (const button of $("tabs").querySelectorAll("[data-tab]")) button.setAttribute("aria-selected",String(button.dataset.tab===tab));
    if (tab !== "garage") showroom = null;
  }
  function open(name="drive",shown=null) {
    look = shown;
    if (look) actions.repaint();
    if (panel.hidden) returnFocus = document.activeElement;
    tab = name;
    panel.hidden = false;
    flag("paneled",true);
    page.scrollTop = 0;
    refresh();
    $("tabs").querySelector(`[data-tab="${name}"]`).focus({preventScroll:true});
    actions.changed();
  }
  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    showroom = look = null;
    flag("paneled",false);
    page.replaceChildren();
    returnFocus?.blur?.();
    actions.changed();
  }

  // Slowly turn the car on a snowy stand.
  function drawShowroom(sprite,length,seconds) {
    if (!showroom || !sprite) return;
    const c = showroom.getContext("2d");
    c.clearRect(0,0,880,380);
    c.save();
    c.translate(440,196);
    c.fillStyle = "#dce8f8";
    c.beginPath(); c.ellipse(0,4,300,168,0,0,7); c.fill();
    c.fillStyle = "#bccde4";
    c.beginPath(); c.ellipse(0,0,262,142,0,0,7); c.fill();
    c.rotate(Math.PI/2+0.35*Math.sin(seconds*0.5));
    c.fillStyle = "#1c2a4766";
    c.beginPath(); c.roundRect(-55,-length*5+10,125,length*10,40); c.fill();
    c.imageSmoothingQuality = "high";
    const tall = 184*sprite.height/sprite.width;
    c.drawImage(sprite,-92,-tall/2,184,tall);
    c.restore();
  }

  function result(event,outcome) {
    const {format} = actions.trials;
    $("medal").className = "medal "+(outcome.medal ?? "");
    $("result-time").textContent = format(outcome.ticks);
    $("result-note").textContent = `${event.name}. `+(outcome.record
      ? outcome.delta===null ? "First time on the board." : `New best by ${Math.abs(outcome.delta).toFixed(2)} s.`
      : `${outcome.delta.toFixed(2)} s off your best.`)+(outcome.prize ? ` +${outcome.prize} kr.` : "");
    $("result-medals").replaceChildren(...["gold","silver","bronze"].map((name,i) =>
      el("li",{},medal(name),event.medals[i]+" s")));
    $("welcome").classList.remove("show");
    $("result").hidden = false;
    $("again").focus({preventScroll:true});
  }

  for (const button of $("tabs").querySelectorAll("[data-tab]")) {
    button.onclick = () => { actions.tap(); tab = button.dataset.tab; page.scrollTop = 0; refresh(); };
  }
  $("close").onclick = close;
  $("menu").onclick = () => { if (!$("result").hidden) return; actions.tap(); panel.hidden ? open("drive") : close(); };
  for (const button of document.querySelectorAll("#choices button")) {
    button.onclick = () => {
      actions.wake();
      actions.tap();
      if (button.dataset.start) actions.start(button.dataset.start);
      else open(button.dataset.panel);
    };
  }
  $("again").onclick = () => actions.start("trial",actions.trials.event.id);
  $("onward").onclick = () => {
    const {events,event} = actions.trials;
    actions.start("trial",events[(events.indexOf(event)+1)%events.length].id);
  };
  $("leave").onclick = () => actions.start("free");

  // A second request during a fade is ignored, so an eager double press starts one thing.
  let fading = false;
  function fade(work) {
    if (fading) return;
    fading = true;
    $("fade").classList.add("on");
    setTimeout(() => { fading = false; work(); $("fade").classList.remove("on"); },380);
  }

  return {
    text, flag, setup, closeSetup, tip, toast, welcome, open, close, refresh, result, fade, drawShowroom, node:$,
    hideResult() { $("result").hidden = true; },
    get look() { return look; },
    get paneled() { return !panel.hidden; },
    get settingUp() { return !$("setup").hidden; },
    get tab() { return panel.hidden ? null : tab; },
    get resulting() { return !$("result").hidden; }
  };
}
