//Hello. Just practice for pushing stuff.

import { useState, useEffect, useRef, useCallback } from "react";
import TitleScreen from "./TitleScreen";
import { getSavedOutfits, saveOutfit, deleteOutfit } from "./utils/outfitStorage";
import SavedOutfitsModal from "./components/SavedOutfitsModal";
import ExportShareModal from "./components/ExportShareModal";
import {
  Clock3,
  MapPin,
  Shirt,
  X,
  ChevronRight,
  Share2,
} from "lucide-react";

import DesignCanvas from "./components/DesignCanvas";
import clothingCatalog from "./data/clothingCatalog.json";
import { getCanvasGarmentIds } from "./utils/canvasSerialization";

function App() {
  const [gameStarted, setGameStarted] = useState(false);
  const [eraOpen, setEraOpen] = useState(false);
  const [regionOpen, setRegionOpen] = useState(false);

  const [selectedEra, setSelectedEra] = useState("All");
  const [selectedRegion, setSelectedRegion] = useState("All");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedGarment, setSelectedGarment] = useState(null);
  const [selectedFrame, setSelectedFrame] = useState("neutral");
  const [selectedBodyType, setSelectedBodyType] = useState("average");

  // LocalStorage outfit persistence state
  const [savedOutfits, setSavedOutfits] = useState([]);
  const [isSavedModalOpen, setIsSavedModalOpen] = useState(false);
  const [outfitNameInput, setOutfitNameInput] = useState("");
  const [loadedCanvasData, setLoadedCanvasData] = useState(null);
  const [isSharingDesign, setIsSharingDesign] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [shareMessage, setShareMessage] = useState("");

  // Ref to hold canvas serializer from DesignCanvas
  const canvasInterfaceRef = useRef(null);

  const handleGeneratePreview = useCallback((backgroundColor) => {
    if (!canvasInterfaceRef.current?.exportOutfitPNG) {
      return Promise.reject(new Error("Canvas is not ready"));
    }

    return canvasInterfaceRef.current.exportOutfitPNG(backgroundColor);
  }, []);


  // Sync saved outfits from localStorage on initial render
  useEffect(() => {
    setSavedOutfits(getSavedOutfits());
  }, []);

  // Save current design configuration + Fabric drawing layers to localStorage
  const handleSaveCurrentOutfit = async () => {
    const nameToSave =
      outfitNameInput.trim() || `Design #${savedOutfits.length + 1}`;

    const metadata = {
      frame: selectedFrame,
      bodyType: selectedBodyType,
      thumbnail: null,
    };

    const garmentIds = selectedGarment ? [selectedGarment.id] : [];
    const canvasJSON =
      canvasInterfaceRef.current?.getCanvasJSON(garmentIds) || null;

    const canvasPayload = {
      drawingJSON: canvasJSON,
    };

    // Generate a small preview of the saved outfit.
    try {
      const imageUrl =
        await canvasInterfaceRef.current?.exportOutfitPNG("#ffffff");

      if (imageUrl) {
        const image = new Image();
        image.src = imageUrl;
        await image.decode();

        const thumbnailCanvas = document.createElement("canvas");
        const scale = Math.min(
          160 / image.width,
          200 / image.height,
          1
        );

        thumbnailCanvas.width = Math.max(
          1, Math.round(image.width * scale)
        );
        thumbnailCanvas.height = Math.max(
          1, Math.round(image.height * scale)
        );

        const context = thumbnailCanvas.getContext("2d");

        if (context) {
          context.drawImage(
            image,
            0,
            0,
            thumbnailCanvas.width,
            thumbnailCanvas.height
          );

          metadata.thumbnail =
            thumbnailCanvas.toDataURL("image/png");
        }
      }
    } catch (error) {
      console.error("Could not generate thumbnail:", error);
    }

    try {
      saveOutfit(nameToSave, canvasPayload, metadata);
      setSavedOutfits(getSavedOutfits());
      setOutfitNameInput("");
    } catch (error) {
      console.error("Could not save outfit:", error);
      alert("Unable to save outfit. Browser storage may be full.");
    }
  };

  // Restore outfit configuration & drawn canvas strokes from localStorage
  const handleLoadOutfit = (outfit) => {
    if (outfit.frame) setSelectedFrame(outfit.frame);
    if (outfit.bodyType) setSelectedBodyType(outfit.bodyType);
    const canvasState = outfit.canvasState || {};
    const legacyGarment = canvasState.selectedGarment;
    const savedGarmentId =
      (canvasState.drawingJSON
        ? getCanvasGarmentIds(canvasState.drawingJSON)[0]
        : null) || legacyGarment?.id;
    setSelectedGarment(
      savedGarmentId
        ? clothingCatalog.items.find((item) => item.id === savedGarmentId) || null
        : null,
    );
    if (canvasState.drawingJSON) {
      setLoadedCanvasData(canvasState.drawingJSON);
    }
  };

  // Delete outfit from localStorage and update UI state
  const handleDeleteOutfit = (id) => {
    const remaining = deleteOutfit(id);
    setSavedOutfits(remaining);
  };


  const handleExportDesign = async ({ name, backgroundColor }) => {
    setIsSharingDesign(true);
    setShareMessage("");

    try {
      const pngDataUrl =
        await canvasInterfaceRef.current?.exportOutfitPNG(backgroundColor);

      if (!pngDataUrl) {
        throw new Error("Could not generate the image.");
      }

      const fileName =
        (name.trim().replace(/[^a-z0-9_-]+/gi, "-") || "closet-design") +
        ".png";

      const link = document.createElement("a");
      link.href = pngDataUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();

      setShareMessage("Your outfit was exported successfully.");
      setIsExportModalOpen(false);
    } catch (error) {
      console.error("Export failed:", error);
      setShareMessage("Unable to export your outfit.");
    } finally {
      setIsSharingDesign(false);
    }
  };

  const handleShareDesign = async ({ name, backgroundColor }) => {
    setIsSharingDesign(true);
    setShareMessage("");
    const fileName = `${name.trim().replace(/[^a-z0-9_-]+/gi, "-") || "closet-design"}.png`;

    try {
      const pngDataUrl =
        await canvasInterfaceRef.current?.exportOutfitPNG(backgroundColor);

      if (!pngDataUrl) {
        throw new Error("The design image could not be created.");
      }

      const imageBlob = await fetch(pngDataUrl).then((response) =>
        response.blob(),
      );
      const imageFile =
        typeof File === "function"
          ? new File([imageBlob], fileName, {
              type: "image/png",
            })
          : null;

      if (
        imageFile &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [imageFile] })
      ) {
        await navigator.share({
          files: [imageFile],
          title: "My Closet Design",
          text: "Check out my design from Closet Design Game.",
        });
        setShareMessage("Your design was shared.");
        return;
      }

      const downloadLink = document.createElement("a");
      downloadLink.href = pngDataUrl;
      downloadLink.download = fileName;
      downloadLink.click();
      setShareMessage(
        "Image sharing isn't supported in this browser, so the design was downloaded instead.",
      );
    } catch (error) {
      if (error?.name === "AbortError") {
        setShareMessage("Sharing was canceled.");
      } else {
        setShareMessage(
          "Unable to share this design. Please try again or export the image.",
        );
      }
    } finally {
      setIsSharingDesign(false);
    }
  };

  // Build the era and region options directly from the catalog.
  const eras = [
    "All",
    ...new Set(clothingCatalog.items.map((item) => item.era)),
  ];

  const regions = [
    "All",
    ...new Set(clothingCatalog.items.map((item) => item.region)),
  ];

  const categories = ["all", "tops", "bottoms", "headwear"];

  // Filter garments using the user's current studio selections.
  const filteredGarments = clothingCatalog.items.filter((item) => {
    const eraMatches =
      selectedEra === "All" || item.era === selectedEra;

    const regionMatches =
      selectedRegion === "All" || item.region === selectedRegion;

    const categoryMatches =
      selectedCategory === "all" ||
      item.category === selectedCategory;

    return eraMatches && regionMatches && categoryMatches;
  });
  //shows the title screen before entering the studio 
  if (!gameStarted) {
    return (
      <TitleScreen onStart={() => setGameStarted(true)} />
    );
  }
  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      {/* Top navigation bar */}
      <nav className="flex min-h-16 flex-wrap items-center justify-between gap-2 bg-white px-4 py-3 shadow-sm sm:px-6">
        <div className="flex items-center gap-3">
          <Shirt size={28} />
          <h1 className="text-lg font-bold sm:text-xl">Closet Design Game</h1>
        </div>

        <div className="flex items-center gap-4">
  <span className="text-sm text-gray-500">
    Fashion Design Studio
  </span>

  {/* Return to title screen */}
  <button
    type="button"
    onClick={() => {
      if (window.confirm(
        "Return to the main menu? Make sure you have saved your outfit."
      )) {
        setGameStarted(false);
      }
    }}
    className="rounded-lg border border-gray-300 bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
  >
    ♡ Main Menu
  </button>
</div>
      </nav>

      <div className="flex flex-col lg:flex-row">
        {/* Studio sidebar */}
        <aside className="w-full shrink-0 border-b bg-white p-4 lg:min-h-[calc(100vh-4rem)] lg:w-72 lg:border-b-0 lg:border-r">
          <h2 className="mb-4 text-lg font-semibold">
            Clothing Studio
          </h2>

          {/* Era drawer */}
          <button
            title="Filter clothing by historical era"
onClick={() => setEraOpen((previous) => !previous)}
            className="mb-2 flex w-full items-center justify-between rounded-lg border p-3 hover:bg-gray-50"
          >
            <span className="flex items-center gap-2">
              <Clock3 size={18} />
              Era
            </span>

            {eraOpen ? (
              <X size={17} />
            ) : (
              <ChevronRight size={17} />
            )}
          </button>

          {eraOpen && (
            <div className="mb-4 ml-3 space-y-1 border-l pl-3">
              {eras.map((era) => (
                <button
                  key={era}
                  title="Choose a historical era"
onClick={() => setSelectedEra(era)}
                  className={`block w-full rounded p-2 text-left text-sm ${
                    selectedEra === era
                      ? "bg-gray-200 font-semibold"
                      : "hover:bg-gray-100"
                  }`}
                >
                  {era}
                </button>
              ))}
            </div>
          )}

          {/* Region drawer */}
          <button
            title="Filter clothing by geographic region"
onClick={() =>
              setRegionOpen((previous) => !previous)
            }
            className="mb-2 flex w-full items-center justify-between rounded-lg border p-3 hover:bg-gray-50"
          >
            <span className="flex items-center gap-2">
              <MapPin size={18} />
              Region
            </span>

            {regionOpen ? (
              <X size={17} />
            ) : (
              <ChevronRight size={17} />
            )}
          </button>

          {regionOpen && (
            <div className="mb-4 ml-3 space-y-1 border-l pl-3">
              {regions.map((region) => (
                <button
                  key={region}
                  title="Choose a geographic region"
onClick={() => setSelectedRegion(region)}
                  className={`block w-full rounded p-2 text-left text-sm ${
                    selectedRegion === region
                      ? "bg-gray-200 font-semibold"
                      : "hover:bg-gray-100"
                  }`}
                >
                  {region}
                </button>
              ))}
            </div>
          )}

          {/* Clothing category buttons */}
          <div className="mt-6">
            <h3 className="mb-2 text-sm font-semibold uppercase text-gray-500">
              Categories
            </h3>

            <div className="grid grid-cols-2 gap-2">
              {categories.map((category) => (
                <button
                  key={category}
                  title="Filter by clothing category"
onClick={() => setSelectedCategory(category)}
                  className={`rounded-lg border px-3 py-2 text-sm capitalize ${
                    selectedCategory === category
                      ? "bg-black text-white"
                      : "bg-white hover:bg-gray-100"
                  }`}
                >
                  {category === "headwear"
                    ? "Hats"
                    : category}
                </button>
              ))}
            </div>
          </div>

          {/* Mannequin customization controls */}
          <div className="mt-6">
            <h3 className="mb-3 text-sm font-semibold uppercase text-gray-500">
              Mannequin Settings
            </h3>
            <p className="mb-2 text-sm font-medium">Frame</p>
            <div className="grid grid-cols-3 gap-2">
              {["feminine", "masculine", "neutral"].map((frame) => (
                <button
                  key={frame}
                  type="button"
                  title="Change the mannequin frame"
onClick={() => setSelectedFrame(frame)}
                  className={`rounded border p-2 text-xs capitalize ${
                    selectedFrame === frame
                      ? "bg-black text-white"
                      : "bg-white hover:bg-gray-100"
                  }`}
                >
                  {frame}
                </button>
              ))}
            </div>

            <p className="mb-2 mt-4 text-sm font-medium">Body Type</p>
            <div className="grid grid-cols-3 gap-2">
              {["slim", "average", "broad"].map((bodyType) => (
                <button
                  key={bodyType}
                  type="button"
                  title="Change the mannequin body type"
onClick={() => setSelectedBodyType(bodyType)}
                  className={`rounded border p-2 text-xs capitalize ${
                    selectedBodyType === bodyType
                      ? "bg-black text-white"
                      : "bg-white hover:bg-gray-100"
                  }`}
                >
                  {bodyType}
                </button>
              ))}
            </div>
          </div>

          {/* Outfit LocalStorage Save / Load Controls */}
          <div className="mt-6 rounded-lg border border-gray-200 bg-gray-50 p-3">
            <h3 className="mb-2 text-sm font-semibold uppercase text-gray-500">
              Saved Outfits
            </h3>
            <div className="space-y-2">
              <input
                type="text"
                placeholder="Outfit name..."
                value={outfitNameInput}
                onChange={(e) => setOutfitNameInput(e.target.value)}
                className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900 focus:border-black focus:outline-none"
              />
              <button
                type="button"
                title="Save your current outfit"
onClick={handleSaveCurrentOutfit}
                className="w-full rounded bg-black py-1.5 text-xs font-semibold text-white hover:bg-gray-800"
              >
                Save Current Look
              </button>
              <button
                type="button"
                title="Browse your saved outfits"
onClick={() => setIsSavedModalOpen(true)}
                className="w-full rounded border border-gray-300 bg-white py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100"
              >
                View Saved Looks ({savedOutfits.length})
              </button>
            </div>
          </div>

          {/* Garments matching the selected filters */}
          <div className="mt-6">
            <h3 className="mb-2 text-sm font-semibold uppercase text-gray-500">
              Garments
            </h3>

            {filteredGarments.length === 0 ? (
              <p className="text-sm text-gray-500">
                No garments match these filters.
              </p>
            ) : (
              <div className="space-y-2">
                {filteredGarments.map((garment) => (
                  <button
                    key={garment.id}
                    title="Place this garment on the mannequin"
onClick={() => setSelectedGarment(garment)}
                    className={`w-full rounded-lg border p-3 text-left ${
                      selectedGarment?.id === garment.id
                        ? "border-black bg-gray-100"
                        : "bg-white hover:bg-gray-50"
                    }`}
                  >
                    <div className="text-sm font-semibold">
                      {garment.name}
                    </div>

                    <div className="mt-1 text-xs text-gray-500">
                      {garment.era} • {garment.region}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Main design area */}
        <main className="flex min-w-0 flex-1 flex-col items-center p-3 sm:p-6">
          <div className="mb-4 flex w-full max-w-4xl flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold">Design Studio</h2>
              <p className="text-sm text-gray-500">
                Choose a garment and customize it using the drawing tools.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShareMessage("");
                setIsExportModalOpen(true);
              }}
              title="Preview, export or share your outfit"
disabled={isSharingDesign}
              className="flex shrink-0 items-center gap-2 rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:cursor-wait disabled:opacity-60"
            >
              <Share2 size={17} />
              {isSharingDesign ? "Preparing..." : "Share Design"}
            </button>
          </div>

          {shareMessage && (
            <p className="mb-3 w-full max-w-4xl text-sm text-gray-600" role="status">
              {shareMessage}
            </p>
          )}

          <div className="w-full max-w-[680px] min-w-0 rounded-xl bg-white p-3 shadow sm:p-5">
            <DesignCanvas
              selectedGarment={selectedGarment}
              frame={selectedFrame}
              bodyType={selectedBodyType}
              onRegisterCanvas={(methods) => {
                canvasInterfaceRef.current = methods;
              }}
              loadedCanvasData={loadedCanvasData}
            />
          </div>
        </main>
      </div>

      {/* LocalStorage Saved Outfits Modal */}
      <SavedOutfitsModal
        isOpen={isSavedModalOpen}
        onClose={() => setIsSavedModalOpen(false)}
        outfits={savedOutfits}
        onLoadOutfit={handleLoadOutfit}
        onDeleteOutfit={handleDeleteOutfit}
      />
      <ExportShareModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onGeneratePreview={handleGeneratePreview}
        onExport={handleExportDesign}
        onShare={handleShareDesign}
        isProcessing={isSharingDesign}
      />

    </div>
  );
}

export default App;