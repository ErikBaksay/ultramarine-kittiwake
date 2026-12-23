"use strict";

// Paint and roof options are composed once from a car and its paint mask.
const paints = [
  {id:"ember", name:"Ember", price:0, color:null, swatch:"#e8480f"},
  {id:"kittiwake", name:"Kittiwake", price:150, color:"#f2f5f8"},
  {id:"ultramarine", name:"Ultramarine", price:250, color:"#2346e0"},
  {id:"spruce", name:"Spruce", price:250, color:"#1f7a55"},
  {id:"rosehip", name:"Rosehip", price:350, color:"#d3224d"},
  {id:"cloudberry", name:"Cloudberry", price:350, color:"#ffb01f"},
  {id:"glacier", name:"Glacier", price:500, color:"#7fd6ea"},
  {id:"midnight", name:"Midnight", price:700, color:"#2b3046"},
  {id:"aurora", name:"Aurora", price:null, color:["#38f5a4","#2aa8d8","#9a4df0"], note:"Light every lantern"}
];
const extras = [
  {id:"none", name:"Bare roof", price:0},
  {id:"stripes", name:"Rally stripes", price:120},
  {id:"skis", name:"Ski rack", price:200},
  {id:"tree", name:"Christmas spruce", price:300}
];

// `art` holds {car, body} images by car id. Sprites are 18 units wide and `tall` units long.
function createPainter(art) {
  const width = 96;
  const layer = (height,size) => {
    const canvas = document.createElement("canvas");
    canvas.width = width*size;
    canvas.height = height*size;
    const c = canvas.getContext("2d");
    c.scale(size,size);
    c.imageSmoothingQuality = "high";
    return {canvas,c};
  };

  function paint(model, color, extra="none", size=1) {
    const {car,body} = art[model.id], height = model.tall*width/18;
    const {canvas,c} = layer(height,size);
    c.drawImage(car,0,0,width,height);
    if (color) {
      const {canvas:coat,c:p} = layer(height,size);
      p.drawImage(body,0,0,width,height);
      p.globalCompositeOperation = "multiply";
      if (Array.isArray(color)) {
        const blend = p.createLinearGradient(20,0,76,height);
        color.forEach((stop,i) => blend.addColorStop(i/(color.length-1),stop));
        p.fillStyle = blend;
      } else p.fillStyle = color;
      p.fillRect(0,0,width,height);
      p.globalCompositeOperation = "destination-in";
      p.drawImage(body,0,0,width,height);
      c.drawImage(coat,0,0,width,height);
    }
    if (extra === "stripes") {
      const {canvas:tape,c:p} = layer(height,size);
      p.fillStyle = "#fff6e6";
      p.fillRect(37,0,8,height);
      p.fillRect(51,0,8,height);
      p.globalCompositeOperation = "destination-in";
      p.drawImage(body,0,0,width,height);
      c.globalAlpha = 0.93;
      c.drawImage(tape,0,0,width,height);
      c.globalAlpha = 1;
    }
    // Loads are laid out for a short roof and move to the middle of a longer one.
    c.translate(0,height/2-72+model.roof*width/18);
    if (extra === "skis" || extra === "tree") {
      c.fillStyle = "#11161f";
      for (const y of [66,92]) c.fillRect(26,y,44,3);
    }
    if (extra === "skis") {
      // Two pairs, birch and white, with wide upturned tips, slim waists and a pole beside each pair.
      const ski = (x,base,tip) => {
        c.beginPath();
        c.moveTo(x-2.3,124);
        c.bezierCurveTo(x-1.5,100,x-1.5,68,x-2.7,46);
        c.bezierCurveTo(x-2.7,40,x-1.2,36,x,35);
        c.bezierCurveTo(x+1.2,36,x+2.7,40,x+2.7,46);
        c.bezierCurveTo(x+1.5,68,x+1.5,100,x+2.3,124);
        c.closePath();
        c.strokeStyle = "#0c111b";
        c.lineWidth = 1.8;
        c.stroke();
        c.fillStyle = base;
        c.fill();
        c.save();
        c.clip();
        c.fillStyle = tip;
        c.fillRect(x-4,34,8,15);
        c.fillRect(x-4,52,8,2.5);
        c.fillRect(x-4,117,8,8);
        c.restore();
        c.fillStyle = "#2a3140";
        c.fillRect(x-1.3,79,2.6,4);
        c.fillRect(x-1.3,87,2.6,3);
      };
      for (const [x,base,tip] of [[32,"#e9c48c","#b3322b"],[38.6,"#e9c48c","#b3322b"],[57.4,"#f7f9fc","#1f4e8c"],[64,"#f7f9fc","#1f4e8c"]]) ski(x,base,tip);
      for (const x of [45,51]) {
        c.fillStyle = "#c9d2de";
        c.fillRect(x-0.6,50,1.2,62);
        c.fillStyle = "#11161f";
        c.fillRect(x-1.2,104,2.4,11);
        c.beginPath(); c.arc(x,54,2.4,0,7); c.fill();
      }
      c.fillStyle = "#11161f";
      for (const y of [67,93]) c.fillRect(27,y,42,1.6);
    }
    if (extra === "tree") {
      const tones = ["#123d2b","#1b553a","#27704b"];
      for (let i=0; i<150; i++) {
        const t = i/150, y = 134-t*96, reach = 3+19*(1-t)**0.8*(0.72+0.28*Math.sin(i*2.7));
        const side = i%2 ? 1 : -1;
        c.strokeStyle = i%9===0 ? "#e8f0fa" : tones[i%3];
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(48,y-5);
        c.lineTo(48+side*reach,y+5);
        c.stroke();
      }
      c.fillStyle = "#c9402f";
      for (const y of [71,98]) c.fillRect(33,y,30,2);
    }
    return canvas;
  }

  // A panel van for traffic, drawn at the same scale as the cars.
  function van(color) {
    const canvas = document.createElement("canvas");
    canvas.width = 104;
    canvas.height = 200;
    const c = canvas.getContext("2d");
    c.fillStyle = "#0d121b";
    c.beginPath(); c.roundRect(13,6,78,190,14); c.fill();
    const side = c.createLinearGradient(14,0,90,0);
    side.addColorStop(0,"#0007"); side.addColorStop(0.16,"#0000"); side.addColorStop(0.84,"#0000"); side.addColorStop(1,"#0008");
    c.fillStyle = color;
    c.beginPath(); c.roundRect(16,8,72,185,12); c.fill();
    c.fillStyle = side;
    c.fill();
    c.fillStyle = "#131c2a";
    c.beginPath(); c.moveTo(21,46); c.lineTo(83,46); c.lineTo(77,66); c.lineTo(27,66); c.fill();
    c.fillStyle = "#101722";
    for (const x of [6,89]) c.fillRect(x,46,9,6);
    // Fresh snow on the cargo roof.
    c.fillStyle = "#e6edf8";
    c.beginPath(); c.roundRect(25,78,54,106,9); c.fill();
    c.fillStyle = "#c3d0e4";
    for (const y of [102,130,158]) c.fillRect(29,y,46,2.5);
    c.fillStyle = "#fff3cf";
    for (const x of [22,68]) c.fillRect(x,8,14,5);
    c.fillStyle = "#c5261c";
    for (const x of [20,72]) c.fillRect(x,189,12,4);
    return canvas;
  }
  return {paint, van};
}
