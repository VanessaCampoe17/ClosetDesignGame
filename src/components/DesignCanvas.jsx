import { useEffect, useRef, useState } from "react";
import * as fabric from "fabric";
import { restoreCanvas, serializeCanvas } from "../utils/canvasSerialization";
import { MousePointer2 } from "lucide-react";
import { floodFill } from "../utils/floodFill";

//Gets the mannequin and clothing information.
import clothingCatalog from "../data/clothingCatalog.json";
// UPDATED Week 4: Keeps the mannequin behind the clothes.
const LAYER_ORDER = {
  mannequin: 0,
  bottoms: 1,
  tops: 2,
  headwear: 3,
  accessories: 4,
  boundary: 5,
};
  // Adjusts clothing position and size.
const GARMENT_FIT = {
  tops: {
    x: 300,
    y: 270,
    width: 145,
    height: 175,
  },
  bottoms: {
    x: 300,
    y: 450,
    width: 125,
    height: 165,
  },
  shoes: {
    x: 300,
    y: 690,
    width: 90,
    height: 55,
  },
  headwear: {
    x: 300,
    y: 75,
    width: 95,
    height: 50,
  },
};

//UPDATED (Increment 2): Body measurements from the mannequin SVGs.
const BODY_LANDMARKS = {
  feminine: {
    slim:    { shoulders: 88, hips: 84, shoulderY: 195, hipY: 430 },
    average: { shoulders: 100, hips: 100, shoulderY: 195, hipY: 430 },
    broad:   { shoulders: 116, hips: 120, shoulderY: 195, hipY: 430 },
  },
  masculine: {
    slim:    { shoulders: 110, hips: 72, shoulderY: 192, hipY: 430 },
    average: { shoulders: 130, hips: 84, shoulderY: 192, hipY: 430 },
    broad:   { shoulders: 156, hips: 100, shoulderY: 192, hipY: 430 },
  },
  neutral: {
    slim:    { shoulders: 92, hips: 76, shoulderY: 195, hipY: 430 },
    average: { shoulders: 110, hips: 90, shoulderY: 195, hipY: 430 },
    broad:   { shoulders: 132, hips: 108, shoulderY: 195, hipY: 430 },
  },
};
//UPDATED: Gets the body measurements for the selected mannequin.
function getBodyLandmarks(frame, bodyType) {
  return BODY_LANDMARKS[frame]?.[bodyType]
    ?? BODY_LANDMARKS.feminine.average;
}
//Week 5: Calculates clothing size for each mannequin.
function getGarmentFit(garment, frame, bodyType) {
  const body = getBodyLandmarks(frame, bodyType);

  const fit = {
    x: 300,
    y: 0,
    width: 0,
    height: 0,
  };

  switch (garment.category) {
    case "tops":
      fit.width = body.shoulders * 1.65;
      fit.height = 220;
      fit.y = 235;
      break;

    case "bottoms":
      fit.width = body.hips * 2.5;
      fit.height = 240;
      fit.y = 420;
      break;

    case "headwear":
      fit.width = 115;
      fit.height = 60;
      fit.y = 25;
      break;

    case "shoes":
      fit.width = 90;
      fit.height = 55;
      fit.y = 730;
      break;

    default:
      return null;
  }

  switch (garment.id) {
    case "1890s-eu-victorian-corset-01":
      fit.width = body.shoulders * 1.45;
      fit.height = 230;
      fit.y = 235;
      break;

    case "1890s-eu-edwardian-skirt-01":
      fit.width = body.hips * 2.8;
      fit.height = 260;
      fit.y = 420;
      break;

    case "1990s-ea-harajuku-skirt-01":
      fit.width = body.hips * 2.4;
      fit.height = 140;
      fit.y = 360;
      break;

    case "1990s-na-carpenter-jeans-01":
      fit.width = body.hips * 1.5;
      fit.height = 380;
      fit.y = 515;
      break;
  }

  return fit;
}

function resizeGarmentDrawings(canvas, garment, oldFit) {
  const newCenter = garment.getCenterPoint();

  const ratioX = garment.scaleX / oldFit.scaleX;
  const ratioY = garment.scaleY / oldFit.scaleY;

  const drawings = canvas.getObjects().filter(
    (object) =>
      object.data?.role === "garment-drawing" &&
      object.data?.garmentId === garment.data?.garmentId
  );

  function transformObject(object) {
    const center = object.getCenterPoint();

    const offsetX = center.x - oldFit.center.x;
    const offsetY = center.y - oldFit.center.y;

    object.set({
      scaleX: object.scaleX * ratioX,
      scaleY: object.scaleY * ratioY,
    });

    object.setPositionByOrigin(
      new fabric.Point(
        newCenter.x + offsetX * ratioX,
        newCenter.y + offsetY * ratioY
      ),
      "center",
      "center"
    );

    object.setCoords();
    object.dirty = true;
  }

  drawings.forEach((drawing) => {
    transformObject(drawing);

    // Resize the clipping boundary along with the drawing.
    if (drawing.clipPath?.absolutePositioned) {
      transformObject(drawing.clipPath);
    }
  });

  canvas.requestRenderAll();
}

function applyGarmentFit(garment, garmentInfo, frame, bodyType) {
  const fit = getGarmentFit(garmentInfo, frame, bodyType);

  if (!fit) return;

  // Remember the garment's previous position and scale.
  const oldFit = {
    center: garment.getCenterPoint(),
    scaleX: garment.scaleX || 1,
    scaleY: garment.scaleY || 1,
  };

  garment.set({
    originX: "center",
    originY: "center",
    scaleX: fit.width / garment.width,
    scaleY: fit.height / garment.height,
  });

  garment.setPositionByOrigin(
    new fabric.Point(fit.x, fit.y),
    "center",
    "center"
  );

  garment.setCoords();

  // Resize existing drawings whenever the garment changes.
  if (garment.canvas) {
    resizeGarmentDrawings(
      garment.canvas,
      garment,
      oldFit
    );
  }
}

//Gets the layer type from the saved data.
function getLayer(object) {
  return object.data?.layerType ?? object.layerType ?? "accessories";
}

//Sorts the canvas objects into the right order.
function sortCanvasLayers(canvas) {
  const objects = [...canvas.getObjects()];

  objects.sort((a, b) => {
    return (
      (LAYER_ORDER[getLayer(a)] ?? 4) -
      (LAYER_ORDER[getLayer(b)] ?? 4)
    );
  });

  objects.forEach((object, index) => {
    canvas.moveObjectTo(object, index);
  });

  canvas.requestRenderAll();
}

//Loads an SVG file so Fabric can display it.
async function loadSVG(path) {
  const result = await fabric.loadSVGFromURL(path);

  const objects = result.objects.filter(Boolean);

  if (objects.length === 0) {
    throw new Error(`Could not load SVG: ${path}`);
  }

  return fabric.util.groupSVGElements(objects, result.options);
}


// Week 9: Render the outfit as a clean, flattened PNG.
// Uses an offscreen Fabric canvas so the editor stays unchanged.
async function renderOutfitOffscreen(canvas, backgroundColor = "#ffffff") {
  if (!canvas) {
    throw new Error("Canvas is not ready");
  }

  const width = canvas.getWidth();
  const height = canvas.getHeight();

  const offscreen = new fabric.StaticCanvas(null, {
    width,
    height,
    backgroundColor,
    renderOnAddRemove: false,
  });

  try {
    const visibleObjects = canvas.getObjects().filter((object) => {
      return (
        object.visible !== false &&
        object.data?.role !== "garment-boundary" &&
        object.data?.layerType !== "boundary"
      );
    });

    // Clone objects so the live editor is never modified.
    // Cloning also preserves Fabric clip paths.
    const clones = await Promise.all(
      visibleObjects.map((object) => object.clone())
    );

    clones.forEach((clone) => {
      clone.set({
        selectable: false,
        evented: false,
        hasControls: false,
        hasBorders: false,
      });

      offscreen.add(clone);
    });

    offscreen.renderAll();

    return offscreen.toDataURL({
      format: "png",
      multiplier: 1,
    });
  } finally {
    await offscreen.dispose();
  }
}


// Erase pixels from paint only. Garments/mannequins are never rasterized.
// Each affected paint object is cropped to its own bounds to limit memory use.
async function erasePaintObject(paint, eraser, canvasWidth, canvasHeight) {
  const bounds = paint.getBoundingRect();
  const left = Math.max(0, Math.floor(bounds.left - 3));
  const top = Math.max(0, Math.floor(bounds.top - 3));
  const right = Math.min(canvasWidth, Math.ceil(bounds.left + bounds.width + 3));
  const bottom = Math.min(canvasHeight, Math.ceil(bounds.top + bounds.height + 3));
  if (right <= left || bottom <= top) return null;

  const source = new fabric.StaticCanvas(null, {
  width: canvasWidth,
  height: canvasHeight,
  enableRetinaScaling: false,
  renderOnAddRemove: false,
  backgroundColor: "transparent",
});

const mask = new fabric.StaticCanvas(null, {
  width: canvasWidth,
  height: canvasHeight,
  enableRetinaScaling: false,
  renderOnAddRemove: false,
  backgroundColor: "transparent",
});
  try {
    const paintCopy = await paint.clone();
    const eraseCopy = await eraser.clone();
    eraseCopy.set({
      clipPath: undefined,
      fill: null, // An eraser must be a line, not a filled path.
      stroke: '#000000',
      opacity: 1,
      globalCompositeOperation: 'source-over',
    });
    source.add(paintCopy);
    mask.add(eraseCopy);
    source.renderAll();
    mask.renderAll();

    const pixels = document.createElement('canvas');
    pixels.width = right - left;
    pixels.height = bottom - top;
    const ctx = pixels.getContext('2d');
    ctx.drawImage(source.lowerCanvasEl, left, top, pixels.width, pixels.height,
      0, 0, pixels.width, pixels.height);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask.lowerCanvasEl, left, top, pixels.width, pixels.height,
      0, 0, pixels.width, pixels.height);
    ctx.globalCompositeOperation = 'source-over';

    const replacement = await fabric.FabricImage.fromURL(pixels.toDataURL('image/png'));
    replacement.set({
      left, top, originX: 'left', originY: 'top',
      selectable: false, evented: false,
      data: { ...paint.data },
    });
    replacement.setCoords();
    return replacement;
  } finally {
    await Promise.all([source.dispose(), mask.dispose()]);
  }
}

async function fillGarmentRegion(
  canvas,
  garment,
  point,
  color
) {
  const width = canvas.getWidth();
  const height = canvas.getHeight();

  // Create a temporary canvas containing only the target garment.
  const temporaryCanvas = new fabric.StaticCanvas(null, {
  width,
  height,
  enableRetinaScaling: false,
  renderOnAddRemove: false,
  backgroundColor: "transparent",
});

  try {
    const garmentClone = await garment.clone();

    temporaryCanvas.add(garmentClone);

    // Include existing paint and drawings on this garment.
    const drawings = canvas.getObjects().filter(
      (object) =>
        object.data?.role === "garment-drawing" &&
        object.data?.garmentId === garment.data?.garmentId
    );

    for (const drawing of drawings) {
      const clone = await drawing.clone();
      temporaryCanvas.add(clone);
    }

    temporaryCanvas.renderAll();

    const context = temporaryCanvas.lowerCanvasEl.getContext("2d");

    const imageData = context.getImageData(
      0,
      0,
      width,
      height
    );

    // Fill the enclosed region that was clicked.
    const filledRegion = floodFill(
      imageData,
      point.x,
      point.y,
      color
    );

    if (!filledRegion) return null;

    // Convert the filled region into a transparent image.
    const outputCanvas = document.createElement("canvas");

    outputCanvas.width = width;
    outputCanvas.height = height;

    const outputContext = outputCanvas.getContext("2d");

    outputContext.putImageData(filledRegion, 0, 0);

    const fillImage = await fabric.FabricImage.fromURL(
      outputCanvas.toDataURL("image/png")
    );

    fillImage.set({
      left: 0,
      top: 0,
      originX: "left",
      originY: "top",
      selectable: false,
      evented: false,
      data: {
        role: "garment-drawing",
        garmentId: garment.data?.garmentId,
        layerType: "accessories",
        paintType: "fill",
      },
    });

    // Prevent paint from extending outside the garment.
    fillImage.clipPath = await makeGarmentClip(garment);

    fillImage.setCoords();

    return fillImage;
  } finally {
    await temporaryCanvas.dispose();
  }
}

//Uses the clothing shape for drawing clips.
async function makeGarmentClip(garment) {
  const clip = await garment.clone();

  //Keep the clip in the same position as the clothing.
  clip.set({
    absolutePositioned: true,
    selectable: false,
    evented: false,
  });

  clip.setCoords();
  return clip;
}

  //Moves the drawing boundary to the selected garment.
function updateGarmentBoundary(canvas, boundary, garment) {
  if (!boundary || !garment) return;

  //Use the garment's actual position and size.
  garment.setCoords();
  const bounds = garment.getBoundingRect();

  boundary.set({
    left: bounds.left,
    top: bounds.top,
    width: bounds.width,
    height: bounds.height,
    scaleX: 1,
    scaleY: 1,
    originX: "left",
    originY: "top",
    visible: true,
  });

  boundary.setCoords();
  canvas.requestRenderAll();
}

  //Gets the mannequin and clothing
// settings that App.jsx already sends to the canvas.


export default function DesignCanvas({
  selectedGarment,
  frame = "feminine",
  bodyType = "average",
  onRegisterCanvas,
  loadedCanvasData,
}) {

  const canvasElRef = useRef(null);
  const canvasContainerRef = useRef(null);
  const fabricCanvasRef = useRef(null);
  const garmentBoundaryRef = useRef(null);

  //Keeps track of the mannequin currently on the canvas.
  const mannequinRef = useRef(null);

  //Keeps track of equipped clothing by category.
  const equippedGarmentsRef = useRef({});
  //Tracks the garment being drawn on.
  const activeDrawingGarmentRef = useRef(null);

 //Keeps track of drawing history.
  const undoStackRef = useRef([]);
  const redoStackRef = useRef([]);
  const eraseQueueRef = useRef(Promise.resolve());


const MAX_HISTORY = 50;

// Prevent old actions from accumulating indefinitely.
function saveHistory(action) {
  undoStackRef.current.push(action);

  if (undoStackRef.current.length > MAX_HISTORY) {
    undoStackRef.current.splice(
      0,
      undoStackRef.current.length - MAX_HISTORY
    );
  }

  // A new action clears the redo history.
  redoStackRef.current = [];
  setHistoryVersion((previous) => previous + 1);
}


  //Updates the undo/redo buttons.
  const [historyVersion, setHistoryVersion] = useState(0);

  //Prevents older SVG loads from replacing newer selections.
  const mannequinLoadRef = useRef(0);
    const garmentLoadRef = useRef(0);

  // Tracks the frames for our FPS counter
  const fpsRef = useRef({
    frames: 0,
    lastTime: 0,
  });

  const [fps, setFps] = useState(0);
  const [strokeWidth, setStrokeWidth] = useState(5);
  const [strokeColor, setStrokeColor] = useState("#ff0000");
  const [opacity, setOpacity] = useState(1);
  const [isEraser, setIsEraser] = useState(false);
  const [isSelectingGarment, setIsSelectingGarment] = useState(false);
  const [activeDrawingGarmentName, setActiveDrawingGarmentName] = useState("");

  const [isFill, setIsFill] = useState(false);

const isFillRef = useRef(false);
const isSelectingGarmentRef = useRef(false);
const fillColorRef = useRef("#ff0000");
const fillBusyRef = useRef(false);

useEffect(() => {
  isFillRef.current = isFill;
  isSelectingGarmentRef.current = isSelectingGarment;
  fillColorRef.current = strokeColor;
}, [isFill, isSelectingGarment, strokeColor]);

  const isEraserRef = useRef(false);

useEffect(() => {
  isEraserRef.current = isEraser;
}, [isEraser]);

  const CANVAS_BG = "#f5f5f5";

  useEffect(() => {
    const canvas = new fabric.Canvas(canvasElRef.current, {
      width: 600,
      height: 800,
      backgroundColor: CANVAS_BG,
    });
    fabricCanvasRef.current = canvas;

if (onRegisterCanvas) {
  onRegisterCanvas({
    getCanvasJSON: (garmentIds) => serializeCanvas(canvas, garmentIds),

    // Allows App.jsx to request a clean PNG.
    exportOutfitPNG: (backgroundColor = "#ffffff") =>
      renderOutfitOffscreen(canvas, backgroundColor),
  });
}


    let animationFrameId;
    const measureFPS = (time) => {
      const tracker = fpsRef.current;
      if (tracker.lastTime === 0) tracker.lastTime = time;
      tracker.frames++;
      const elapsed = time - tracker.lastTime;
      if (elapsed >= 1000) {
        setFps(Math.round((tracker.frames * 1000) / elapsed));
        tracker.frames = 0;
        tracker.lastTime = time;
      }
      animationFrameId = requestAnimationFrame(measureFPS);
    };
    animationFrameId = requestAnimationFrame(measureFPS);
    /*
    const mannequin = new fabric.Rect({
      left: 200,
      top: 250,
      width: 200,
      height: 350,
      fill: "#dcdcdc",
      selectable: false,
    });
    canvas.add(mannequin);
    */

    // Placeholder garment boundary
    const garmentBoundary = new fabric.Rect({
      left: 300,
      top: 200,
      width: 120,
      height: 140,
      fill: "transparent",
      stroke: "#888",
      strokeDashArray: [5, 5],
      data: { role: "garment-boundary", layerType: "boundary" },
      selectable: false,
      evented: false,
    });
    garmentBoundary.layerType = "boundary";
    canvas.add(garmentBoundary);
    garmentBoundaryRef.current = garmentBoundary;

    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.decimate = 2;
    canvas.isDrawingMode = true;

        //Clip drawings to the actual clothing.
    const handlePathCreated = async (e) => {
    const path = e.path;

    // Erase paint from any clothing or mannequin drawing.
if (isEraserRef.current) {
  canvas.remove(path);
  path.setCoords();

  // Queue erase operations to prevent overlapping updates.
  eraseQueueRef.current = eraseQueueRef.current
    .then(async () => {
      const affected = canvas.getObjects().filter(
        (object) =>
          (
            object.data?.role === "garment-drawing" ||
            object.data?.role === "mannequin-drawing"
          ) &&
          (
            object.intersectsWithObject(path) ||
            path.isContainedWithinObject(object) ||
            object.isContainedWithinObject(path)
          )
      );

      const changes = [];

      for (const original of affected) {
        if (!canvas.getObjects().includes(original)) continue;

        const replacement = await erasePaintObject(
          original,
          path,
          canvas.getWidth(),
          canvas.getHeight()
        );

        if (
          !replacement ||
          !canvas.getObjects().includes(original)
        ) continue;

        const index = canvas.getObjects().indexOf(original);

        canvas.remove(original);
        canvas.insertAt(index, replacement);

        changes.push({ original, replacement });
      }

      if (changes.length) {
        saveHistory({
          type: "erase",
          changes,
        });

        sortCanvasLayers(canvas);
      }

      canvas.requestRenderAll();
    })
    .catch((error) => {
      console.error("Erase failed:", error);
    });

  return;
}

    //Draw on the currently selected garment.
  // Draw on clothing when selected; otherwise draw on the mannequin.
const target = activeDrawingGarmentRef.current || mannequinRef.current;

  if (!target || !canvas.getObjects().includes(target)) {
    canvas.remove(path);
    canvas.requestRenderAll();
    return;
  }

  //Remember which clothing this drawing belongs to.
  const isMannequin = target.data?.role === "mannequin";

path.data = {
  ...(path.data || {}),
  role: isMannequin ? "mannequin-drawing" : "garment-drawing",
  garmentId: isMannequin ? null : target.data?.garmentId,
  layerType: "accessories",
};

  //Hides the stroke until the clothing clip is ready
  path.set({ visible: false });

  try {
    // Garment strokes stay clipped to clothing.
// Mannequin strokes are clipped to the mannequin.
const clip = await makeGarmentClip(target);

    if (!canvas.getObjects().includes(path)) return;

    path.clipPath = clip;
    path.set({ visible: true });
    path.setCoords();

    //drawing for the undo button
    saveHistory({
        type: "drawing",
        path: path,
    });

    sortCanvasLayers(canvas);
  } catch (error) {
    canvas.remove(path);
    console.error("Could not clip drawing:", error);
  }

  canvas.requestRenderAll();
};

    canvas.on("path:created", handlePathCreated);
    sortCanvasLayers(canvas);

    // Paint bucket tool.
const handleFillClick = async (event) => {
  if (isSelectingGarmentRef.current) {
    const point = canvas.getScenePoint(event.e);
    const target = canvas
      .getObjects()
      .filter((object) => object.data?.role === "garment")
      .reverse()
      .find((garment) => garment.containsPoint(point));

    if (!target) return;

    activeDrawingGarmentRef.current = target;
    updateGarmentBoundary(canvas, garmentBoundaryRef.current, target);
    setActiveDrawingGarmentName(
      clothingCatalog.items.find(
        (item) => item.id === target.data?.garmentId
      )?.name || "Selected garment"
    );
    setIsSelectingGarment(false);
    setIsEraser(false);
    setIsFill(false);
    return;
  }

  if (!isFillRef.current || fillBusyRef.current) return;

  const point = canvas.getScenePoint(event.e);

  // Find the topmost garment underneath the click.
  const garments = canvas
    .getObjects()
    .filter(
      (object) => object.data?.role === "garment"
    )
    .reverse();

  const target = garments.find(
    (garment) => garment.containsPoint(point)
  );

  if (!target) return;

  fillBusyRef.current = true;

  try {
    const filledRegion = await fillGarmentRegion(
      canvas,
      target,
      point,
      fillColorRef.current
    );

    if (!filledRegion) return;

    // Make sure the garment still exists.
    if (!canvas.getObjects().includes(target)) return;

    canvas.add(filledRegion);

    // Reuse the existing drawing undo/redo system.
    saveHistory({
      type: "drawing",
      path: filledRegion,
    });

    activeDrawingGarmentRef.current = target;

    updateGarmentBoundary(
      canvas,
      garmentBoundaryRef.current,
      target
    );

    sortCanvasLayers(canvas);
    canvas.requestRenderAll();

  } catch (error) {
    console.error("Paint bucket failed:", error);
  } finally {
    fillBusyRef.current = false;
  }
};

canvas.on("mouse:down", handleFillClick);

    
return () => {
  cancelAnimationFrame(animationFrameId);
  canvas.off("path:created", handlePathCreated);

  canvas.off("mouse:down", handleFillClick);

  // Sprint 3: Release references to unused canvas objects.
  undoStackRef.current = [];
  redoStackRef.current = [];
  equippedGarmentsRef.current = {};
  activeDrawingGarmentRef.current = null;
  mannequinRef.current = null;
  garmentBoundaryRef.current = null;
  fabricCanvasRef.current = null;

  // Dispose Fabric's rendering resources.
  void canvas.dispose();
};

  }, []);
  // NEW (Increment 2): Displays the mannequin based on frame and body type.
useEffect(() => {
  const canvas = fabricCanvasRef.current;
  if (!canvas) return;

  const mannequinPath = clothingCatalog.mannequins?.[frame]?.[bodyType];

  if (!mannequinPath) {
    console.error("Could not find mannequin:", frame, bodyType);
    return;
  }

  const loadId = ++mannequinLoadRef.current;
  let cancelled = false;

  async function updateMannequin() {
    try {
      const mannequin = await loadSVG(mannequinPath);

      if (cancelled || loadId !== mannequinLoadRef.current) return;

      // UPDATED (Increment 2): Fits the mannequin inside the canvas.
// Keeps its original proportions instead of stretching it.
    const canvasWidth = canvas.getWidth();
    const canvasHeight = canvas.getHeight();

    const scale = Math.min(
    (canvasWidth - 40) / mannequin.width,
    (canvasHeight - 40) / mannequin.height
      );
//);

    mannequin.set({
      originX: "center",
      originY: "center",
      scaleX: scale,
      scaleY: scale,
      selectable: false,
      evented: false,
      data: {
      role: "mannequin",
      layerType: "mannequin",
      frame, bodyType,
  },
});

// UPDATED: Places the mannequin in the middle of the drawing area.
mannequin.setPositionByOrigin(
  new fabric.Point(canvasWidth / 2, canvasHeight / 2),
  "center",
  "center"
);

mannequin.setCoords();
      

      // Removes the old mannequin before adding the new one.
      if (mannequinRef.current) {
        canvas.remove(mannequinRef.current);
      }

      mannequinRef.current = mannequin;
      canvas.add(mannequin);

      // Refit every equipped garment to the new mannequin.
const garments = canvas.getObjects().filter(
  (object) => object.data?.role === "garment"
);

garments.forEach((garment) => {
  const garmentInfo = clothingCatalog.items.find(
    (item) => item.id === garment.data?.garmentId
  );

  if (!garmentInfo) return;

  applyGarmentFit(
    garment,
    garmentInfo,
    frame,
    bodyType
  );
});

// Update the drawing boundary.
if (activeDrawingGarmentRef.current) {
  updateGarmentBoundary(
    canvas,
    garmentBoundaryRef.current,
    activeDrawingGarmentRef.current
  );
}

canvas.requestRenderAll();

      // UPDATED (Week 4): Keeps the mannequin behind the clothing.
      sortCanvasLayers(canvas);
    } catch (error) {
      console.error("Failed to load mannequin:", error);
    }
  }

  updateMannequin();

  return () => {
    cancelled = true;
  };
}, [frame, bodyType]);
    // NEW (Increment 2): Loads clothing when a garment is selected.
useEffect(() => {
  const canvas = fabricCanvasRef.current;
  if (!canvas || !selectedGarment?.svgPath) return;

  const loadId = ++garmentLoadRef.current;
  let cancelled = false;

  async function updateGarment() {
    try {
      const garment = await loadSVG(selectedGarment.svgPath);

      if (cancelled || loadId !== garmentLoadRef.current) return;

      const category = selectedGarment.category;

const oldGarment = canvas.getObjects().find(
  (object) =>
    object.data?.role === "garment" &&
    object.data?.layerType === category
) || null;

      // Starting size and position for testing the SVG.
      // We'll replace this with body-landmark fitting.
      const mannequin = mannequinRef.current;

      if (!mannequin) return;

      // UPDATED (Week 5): Fit clothing to the selected mannequin.
garment.set({
  data: {
    role: "garment",
    layerType: category,
    garmentId: selectedGarment.id,
  },
});

applyGarmentFit(
  garment,
  selectedGarment,
  frame,
  bodyType
);

      const removedDrawings = [];

// Find all existing garments in the same category.
const previousGarments = canvas.getObjects().filter(
  (object) =>
    object.data?.role === "garment" &&
    object.data?.layerType === category
);

for (const previousGarment of previousGarments) {
  const oldId = previousGarment.data?.garmentId;

  // Remove all paint associated with the old garment.
  if (oldId !== selectedGarment.id) {
    const oldDrawings = canvas.getObjects().filter(
      (object) =>
        object.data?.role === "garment-drawing" &&
        object.data?.garmentId === oldId
    );

    oldDrawings.forEach((object) => {
      removedDrawings.push(object);
      canvas.remove(object);
    });
  }

  // Remove the old clothing itself.
  canvas.remove(previousGarment);
}

      equippedGarmentsRef.current[category] = garment;
      canvas.add(garment);

        // Remember the clothing change for Undo/Redo.
          saveHistory({
              type: "clothing",
              category: category,
              previousGarment: oldGarment || null,
              newGarment: garment,
              removedDrawings: removedDrawings,
          });

          //Draw on the most recently selected garment.
        activeDrawingGarmentRef.current = garment;
          setActiveDrawingGarmentName(selectedGarment.name);

      //Move the drawing boundary to this garment.
    
      updateGarmentBoundary(
       canvas,
       garmentBoundaryRef.current,
       garment
      );

      //Keeps the clothing in the right layer.
      sortCanvasLayers(canvas);
    } catch (error) {
      console.error("Failed to load clothing:", error);
    }
  }

  updateGarment();

  return () => {
    cancelled = true;
  };
}, [selectedGarment]);

  // Keep Fabric's logical 600x800 drawing area while scaling its display on narrow screens.
  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;
    const resizeCanvas = () => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return;
      const width = Math.min(600, container.clientWidth);
      if (width <= 0) return;
      canvas.setDimensions({ width: `${width}px`, height: `${(width * 800) / 600}px` }, { cssOnly: true });
      canvas.calcOffset();
    };
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(container);
    resizeCanvas();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !loadedCanvasData) return;

    let isCurrent = true;
    restoreCanvas(canvas, loadedCanvasData)
      .then(() => {
        if (!isCurrent) return;
        garmentBoundaryRef.current =
          canvas.getObjects().find((object) => object.data?.role === "garment-boundary") ||
          canvas.getObjects().find(
            (object) =>
              object.type === "rect" &&
              object.stroke === "#888" &&
              Array.isArray(object.strokeDashArray),
          ) ||
          null;
        // Layer metadata may not survive serialization; retain saved order
        // unless the serialization utility explicitly restores layerType.
        if (canvas.getObjects().every((object) => object.layerType)) {
          sortCanvasLayers(canvas);
        }
      })
      .catch((error) => {
        if (isCurrent) console.error("Failed to restore saved canvas:", error);
      });

    return () => {
      isCurrent = false;
    };
  }, [loadedCanvasData]);

           // Finds the currently equipped garment for drawing.
function refreshActiveGarment() {
  const canvas = fabricCanvasRef.current;
  if (!canvas) return;

  const garments = canvas.getObjects().filter(
    (object) => object.data?.role === "garment"
  );

  activeDrawingGarmentRef.current = garments.at(-1) || null;

  if (activeDrawingGarmentRef.current) {
    updateGarmentBoundary(
      canvas,
      garmentBoundaryRef.current,
      activeDrawingGarmentRef.current
    );
  } else if (garmentBoundaryRef.current) {
    garmentBoundaryRef.current.set({ visible: false });
  }
}

// Undo the last drawing or clothing change.
function handleUndo() {
  const canvas = fabricCanvasRef.current;
  if (!canvas) return;

  const action = undoStackRef.current.pop();
  if (!action) return;

  if (action.type === "drawing") {
    canvas.remove(action.path);
  }

  if (action.type === "erase") {
    action.changes.forEach(({ original, replacement }) => {
      canvas.remove(replacement);
      canvas.add(original);
    });
  }

  if (action.type === "clothing") {
    canvas.remove(action.newGarment);

    if (action.previousGarment) {
      canvas.add(action.previousGarment);
    }

    action.removedDrawings.forEach((path) => {
      canvas.add(path);
    });

    equippedGarmentsRef.current[action.category] =
      action.previousGarment || undefined;

    refreshActiveGarment();
  }

  redoStackRef.current.push(action);
  sortCanvasLayers(canvas);
  setHistoryVersion((previous) => previous + 1);
}

// Redo the last undone drawing or clothing change.
function handleRedo() {
  const canvas = fabricCanvasRef.current;
  if (!canvas) return;

  const action = redoStackRef.current.pop();
  if (!action) return;

  if (action.type === "drawing") {
    const garmentExists = canvas.getObjects().some(
      (object) =>
        object.data?.role === "garment" &&
        object.data?.garmentId === action.path.data?.garmentId
    );

    const isMannequinDrawing =
  action.path.data?.role === "mannequin-drawing";

if (garmentExists || (isMannequinDrawing && mannequinRef.current)) {
  canvas.add(action.path);
}
  }

  if (action.type === "erase") {
    action.changes.forEach(({ original, replacement }) => {
      canvas.remove(original);
      canvas.add(replacement);
    });
  }

  if (action.type === "clothing") {
    if (action.previousGarment) {
      canvas.remove(action.previousGarment);
    }

    action.removedDrawings.forEach((path) => {
      canvas.remove(path);
    });

    canvas.add(action.newGarment);

    equippedGarmentsRef.current[action.category] =
      action.newGarment;

    refreshActiveGarment();
  }

  undoStackRef.current.push(action);
  sortCanvasLayers(canvas);
  setHistoryVersion((previous) => previous + 1);
}

  //Keep the brush in sync with the controls
  useEffect(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !canvas.freeDrawingBrush) return;

    canvas.isDrawingMode = !isFill && !isSelectingGarment;

canvas.defaultCursor = isSelectingGarment
  ? "pointer"
  : isFill
    ? "crosshair"
    : "default";

    canvas.freeDrawingBrush.width = strokeWidth;
    const hex = strokeColor.replace("#", "");
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);

canvas.freeDrawingBrush.color = isEraser
  ? "rgba(0, 0, 0, 1)"
  : `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }, [
    strokeWidth,
    strokeColor,
    opacity,
    isEraser,
    isFill,
    isSelectingGarment,
  ]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 sm:gap-4">
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Width: {strokeWidth}
          <input
            type="range"
            min="1"
            max="50"
            title="Adjust brush thickness"
value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
          />
        </label>
<label className="flex items-center gap-2 text-sm">
          Color:
          <input
            type="color"
            title="Choose your drawing color"
value={strokeColor}
            onChange={(e) => setStrokeColor(e.target.value)}
            disabled={isEraser}
          />
        </label>
<label className="flex flex-wrap items-center gap-2 text-sm">
          Opacity: {opacity.toFixed(2)}
          <input
            type="range"
            min="0.1"
            max="1"
            step="0.05"
            title="Adjust brush transparency"
value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            disabled={isEraser}
          />
        </label>
        <button
  type="button"
          title="Click a garment on the canvas to select it for brushing"
          aria-pressed={isSelectingGarment}
          onClick={() => {
            setIsSelectingGarment((previous) => !previous);
            setIsEraser(false);
            setIsFill(false);
          }}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${
            isSelectingGarment
              ? "bg-blue-600 text-white"
              : "bg-white hover:bg-gray-100"
          }`}
        >
          <MousePointer2 size={16} />
          Select Garment
        </button>

        <button
          type="button"
  title="Draw on your garment"
onClick={() => {
            setIsSelectingGarment(false);
    setIsEraser(false);
    setIsFill(false);
  }}
  className={`rounded-lg border px-3 py-2 text-sm font-medium ${
    !isEraser && !isFill
      ? "bg-blue-600 text-white"
      : "bg-white hover:bg-gray-100"
  }`}
>
  Brush
</button>

<button
  type="button"
  title="Erase painted strokes"
onClick={() => {
    setIsSelectingGarment(false);
    setIsEraser(true);
    setIsFill(false);
  }}
  className={`rounded-lg border px-3 py-2 text-sm font-medium ${
    isEraser
      ? "bg-blue-600 text-white"
      : "bg-white hover:bg-gray-100"
  }`}
>
  Eraser
</button>

<button
  type="button"
  title="Fill an area with the selected color"
onClick={() => {
    setIsSelectingGarment(false);
    setIsEraser(false);
    setIsFill(true);
  }}
  className={`rounded-lg border px-3 py-2 text-sm font-medium ${
    isFill
      ? "bg-blue-600 text-white"
      : "bg-white hover:bg-gray-100"
  }`}
>
  Fill
</button>

<button
  type="button"
  title="Download your outfit as an image"
onClick={async () => {
    try {
      const canvas = fabricCanvasRef.current;
      const png = await renderOutfitOffscreen(canvas);

      const link = document.createElement("a");
      link.href = png;
      link.download = "outfit.png";
      link.click();
    } catch (error) {
      console.error("PNG export failed:", error);
      alert("PNG export failed. Check the console.");
    }
  }}
>
  Export
</button>

      {/* Undo and redo drawing buttons. */}
<button
  title="Undo your last change"
onClick={handleUndo}
   disabled={undoStackRef.current.length === 0}
>
  Undo
</button>

<button
  title="Restore your last undone change"
onClick={handleRedo}
  disabled={redoStackRef.current.length === 0}
>
  Redo
</button>
      </div>

      <p className="mb-3 text-sm text-gray-600" role="status">
        {isSelectingGarment
          ? "Click a garment on the canvas to make it the brush target."
          : activeDrawingGarmentName
            ? `Brush target: ${activeDrawingGarmentName}`
            : "No garment selected; brushing will target the mannequin."}
      </p>

      <div className="mb-3 text-sm">
        <strong>FPS: {fps}</strong>
      </div>

      <div
        ref={canvasContainerRef}
        className="w-full max-w-[600px] overflow-hidden rounded-lg"
      >
        <canvas
          ref={canvasElRef}
          aria-label="Outfit design drawing canvas"
        />
      </div>
    </div>
  );
}
