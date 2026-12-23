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
    if (end) node.append(typeof end === "string" ? el(end.length>3 ? "em" : "kbd",{textContent:end}) : end);
    return node;
  };
  const group = (...items) => el("div",{className:"group"},...items.filter(Boolean));
  const title = value => el("h2",{textContent:value});
  const primary = (label,action) => el("button",{className:"primary",textContent:label,onclick:() => { actions.tap(); action(); }});
  const toggle = (name,note,on,choose) => {
    const node = row(name,note,el("i",{className:"switch"}),() => { choose(!on); refresh(); });
    node.setAttribute("role","switch");
    node.setAttribute("aria-checked",String(on));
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
  const change = field => value => { state[field] = value; profile.save(); actions.preferences(field); };
  const main = {
    time:["Light",[["auto","Changing"],["golden","Golden"],["dusk","Dusk"],["night","Night"]],{
      auto:"A full day and night passes as you drive.", golden:"Always low, warm sun.",
      dusk:"Always blue evening with lit windows.", night:"Always dark, with headlights and northern lights."}],
    picture:["Graphics",[["auto","Automatic"],["sharp","Sharpest"],["smooth","Smoothest"]],{
      auto:"Adjusts itself to this device.", sharp:"Finest detail. Best on a fast device.",
      smooth:"Less detail and snow. Best if driving stutters, or to save battery."}]
  };
  const option = (field,after) => {
    const [name,options,notes] = main[field];
    return {name,note:notes[state[field]],control:segments(options,state[field],change(field),after)};
  };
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
    box.replaceChildren(...["time","picture"].map(field => {
      const {name,note,control} = option(field,fillSetup);
      return el("div",{className:"choice"},heading(name),control,el("p",{textContent:note}));
    }));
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
      if (mode === "test") return [title("Test drive"),primary("Resume",close),
        group(row("Back to the garage","End the test drive","G",actions.endTry))];
      const free = () => actions.start("free");
      const list = [title(mode==="title" ? "Where to?" : "Paused"),mode==="title" ? primary("Free drive",free) : primary("Resume",close),
        group(
          job ? row("Hand back the parcel",`For ${job.stop.name}`,"P",() => { actions.dropPost(); close(); })
            : row("Take a parcel","Follow the gold arrows and stop in the ring","P",() => actions.start("post")),
          mode==="trial" && row("Free drive","Leave the run and wander","",free),
          mode!=="title" && row("Photo mode","Free camera, zoom and time of day","C",actions.photo),
          mode!=="title" && row("Title screen","Progress is saved as you go","",actions.quit)
        )];
      const facts = el("dl",{id:"facts"});
      for (const [name,value] of [["Parcels delivered",state.deliveries],["Best delivery streak",state.streak],
        ["Best slide chain",state.bestDrift.toLocaleString("en")],["Lanterns lit",`${actions.lanterns()} of ${actions.lanternTotal}`],
        ["Medals",`${Object.values(state.medals).length} of ${actions.trials.events.length}`]]) {
        facts.append(el("div",{},el("dt",{textContent:name}),el("dd",{textContent:value})));
      }
      list.push(heading("Your winter"),facts);
      return list;
    },
    runs() {
      const {events,format} = actions.trials;
      return [title("Timed runs"),el("p",{textContent:"The clock starts when you set off. Your best run comes along as a ghost."}),
        group(...events.map(event => {
          const best = event.best?.at(-1);
          const node = row(event.name,event.place,el("em",{},best ? format(best) : "No time yet",el("small",{textContent:`Gold ${event.medals[0]} s`})),
            () => actions.start("trial",event.id));
          node.prepend(medal(best && actions.trials.medal(event,best)));
          return node;
        }))];
    },
    garage() {
      showroom = el("canvas",{id:"showroom",width:1500,height:480});
      const owns = (list,id) => state[list].includes(id);
      const wanted = [[cars,"car","cars"],[paints,"paint","paints"],[extras,"extra","extras"]]
        .filter(([,field,list]) => !owns(list,look[field])).map(([items,field,list]) => [items.find(item => item.id===look[field]),list]);
      const keep = () => { for (const field of ["car","paint","extra"]) state[field] = look[field]; profile.save(); };
      const show = () => { actions.repaint(); refresh(); };

      // Tapping only shows a thing on the stand. Buying is always its own button.
      const status = (item,field,list) => item.id===state[field] ? "Fitted" : owns(list,item.id) ? "Owned" : item.price===null ? item.note : `${item.price} kr`;
      const picker = (className,items,field,list,fill) => {
        const node = el("div",{className});
        for (const item of items) {
          const button = el("button",{onclick:() => {
            actions.tap();
            look = {...look,[field]:item.id};
            if (owns("cars",look.car) && owns("paints",look.paint) && owns("extras",look.extra)) keep();
            show();
          }});
          fill(button,item,status(item,field,list));
          button.setAttribute("aria-pressed",String(item.id===look[field]));
          node.append(button);
        }
        return node;
      };
      const label = (button,item,note) => button.append(item.name,el("small",{textContent:note}));

      const price = wanted.reduce((sum,[item]) => sum+item.price,0), locked = wanted.find(([item]) => item.price===null);
      const buy = el("button",{id:"buy",className:"primary",disabled:!wanted.length || Boolean(locked) || price>state.kroner,
        textContent:!wanted.length ? "Yours" : locked ? locked[0].note : price>state.kroner ? `${price} kr, ${price-state.kroner} to go` : `Buy for ${price} kr`,
        onclick:() => {
          state.kroner -= price;
          for (const [item,list] of wanted) state[list].push(item.id);
          actions.sound("bank");
          keep();
          show();
        }});
      const car = cars.find(item => item.id===look.car), paint = paints.find(item => item.id===look.paint), extra = extras.find(item => item.id===look.extra);
      const stage = el("div",{id:"stage"},showroom,el("div",{},
        el("p",{},car.name,el("small",{textContent:paint.name+(extra.id==="none" ? "" : `, ${extra.name.toLowerCase()}`)})),
        el("button",{id:"try",textContent:"Test drive, 30 s",onclick:() => { actions.tap(); actions.tryCar(look); }}),buy));
      return [stage,heading("Car"),
        picker("models",cars,"car","cars",(button,item,note) => {
          button.append(el("i",{},actions.portrait(item,look.paint)));
          label(button,item,note);
          button.append(el("small",{className:"trait",textContent:item.note}));
        }),
        heading("Paint"),
        picker("dots",paints,"paint","paints",(button,item,note) => {
          button.style.background = Array.isArray(item.color) ? `linear-gradient(135deg,${item.color})` : item.color ?? item.swatch;
          button.title = `${item.name}, ${note}`;
          button.setAttribute("aria-label",button.title);
        }),
        el("p",{textContent:`${paint.name}. ${status(paint,"paint","paints")}.`}),
        heading("Roof"),picker("chips",extras,"extra","extras",label),
        el("p",{textContent:"Earn kroner from parcels, slides, lanterns and medals."})];
    },
    settings() {
      const wide = field => {
        const {name,note,control} = option(field);
        return el("div",{className:"row wide"},el("span",{},name,el("small",{textContent:note})),control);
      };
      const list = el("dl",{id:"shortcuts"});
      for (const [name,value] of [["Drive","W A S D or arrows"],["Slide","Space and steer"],["Horn","H"],["Back on the road","R"],
        ["Parcel","P"],["Timed runs","T"],["Garage","G"],["Map","M"],["Change the light","N"],["Photo mode","C"],["Driving limits","B"],
        ["Menu","Esc"]]) list.append(el("div",{},el("dt",{textContent:name}),el("dd",{},el("kbd",{textContent:value}))));
      return [title("Settings"),group(wide("time"),wide("picture")),
        group(toggle("Sound","Engine, tyres and weather",state.sound,change("sound")),toggle("Music","A quiet score while you drive",state.music,change("music"))),
        group(toggle("Driving limits","Outline where the car can go",actions.bounds(),actions.setBounds),
          row("Show the tips again","Short suggestions while you drive","",() => { state.tips = []; profile.save(); close(); toast("Tips are back"); })),
        heading("On a phone"),el("p",{textContent:"Hold anywhere to drive and pull to steer. Pull hard at speed to slide. Let go to stop."}),
        heading("Gamepad"),el("p",{textContent:"Triggers to drive and brake, left stick to steer, A to slide."}),
        el("div",{className:"keyboard"},heading("Keyboard"),list)];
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
    $("wallet").firstElementChild.textContent = `${state.kroner.toLocaleString("en")} kr`;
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

  // Slowly turn the car on a bright studio floor.
  function drawShowroom(sprite,length,seconds) {
    if (!showroom || !sprite) return;
    const c = showroom.getContext("2d");
    c.clearRect(0,0,1500,480);
    c.save();
    c.translate(750,240);
    c.rotate(Math.PI/2+0.22*Math.sin(seconds*0.5));
    const tall = 206*sprite.height/sprite.width, long = length*206/18;
    c.fillStyle = "#24344f";
    c.filter = "blur(16px)";
    c.globalAlpha = 0.5;
    c.beginPath(); c.roundRect(-78,-long/2+8,172,long,44); c.fill();
    c.filter = "none";
    c.globalAlpha = 1;
    c.imageSmoothingQuality = "high";
    c.drawImage(sprite,-103,-tall/2,206,tall);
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
