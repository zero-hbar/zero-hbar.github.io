/* ============================================================
   A WORTHLESS ENDEAVOR — gallery.js

   WHAT THIS FILE DOES

   1. Reads the category from the gallery page's address.
   2. Loads the works listed in artworks.json.
   3. Builds the selected gallery.
   4. Opens larger images in a lightbox.
   5. Shows an order link only when a valid purchase URL exists.

   TO ADD OR REMOVE AN ARTWORK:
   Edit artworks.json. You do not need to edit this script.

   TO CHANGE A CATEGORY'S HEADING OR INTRODUCTION:
   Edit the CATEGORIES section below.

   This script is for gallery.html. It does not control the
   animated field or the Archive's rotating previews.
   ============================================================ */

(() => {
  "use strict";

  /* ------------------------------------------------------------
     CATEGORY SETTINGS

     Each key must match:
     - The category value in artworks.json.
     - The category in the link in index.html.

     "title" appears at the top of the gallery.
     "intro" is optional; use "" to leave it blank.
     "archiveSection" identifies where the back link should go.
     ------------------------------------------------------------ */

  const CATEGORIES = {
    street: {
      title: "Street",
      intro: "",
      archiveSection: "photographs"
    },

    landscape: {
      title: "Landscape",
      intro: "",
      archiveSection: "photographs"
    },

    macro: {
      title: "Macro",
      intro: "",
      archiveSection: "photographs"
    },

    horses: {
      title: "Horses",
      intro: "",
      archiveSection: "photographs"
    },

    lithography: {
      title: "Lithography",
      intro: "",
      archiveSection: "printmaking"
    },

    relief: {
      title: "Relief",
      intro: "",
      archiveSection: "printmaking"
    },

    "etching-drypoint": {
      title: "Etching / Drypoint",
      intro: "",
      archiveSection: "printmaking"
    },

    "logo": {
      title: "Logos & Icons",
      intro: "",
      archiveSection: "graphic-design"
    },

    "business-design": {
      title: "Business Solutions",
      intro: "",
      archiveSection: "graphic-design"
    },

    "web-design": {
      title: "Web Design",
      intro: "",
      archiveSection: "graphic-design"
    }
  };

  /* ------------------------------------------------------------
     FILE SETTINGS

     CATALOG_PATH is relative to gallery.html.
     Change it only if you move artworks.json.
     ------------------------------------------------------------ */

  const CATALOG_PATH = "artworks.json";

  /* ------------------------------------------------------------
     PAGE ELEMENTS

     These IDs correspond to elements in gallery.html.
     ------------------------------------------------------------ */

  const title = document.getElementById("galleryTitle");
  const intro = document.getElementById("galleryIntro");
  const back = document.getElementById("galleryBack");
  const status = document.getElementById("galleryStatus");
  const grid = document.getElementById("galleryGrid");

  const lightbox = document.getElementById("galleryLightbox");
  const lightboxImage = document.getElementById("lightboxImage");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const closeButton = document.getElementById("lightboxClose");
  const previousButton = document.getElementById("lightboxPrevious");
  const nextButton = document.getElementById("lightboxNext");

  /* ------------------------------------------------------------
     GALLERY STATE

     These values are managed by the script. There is no need to
     edit them when adding artwork.
     ------------------------------------------------------------ */

  let works = [];
  let currentIndex = 0;
  let returnFocusTo = null;

  /* ------------------------------------------------------------
     SMALL HELPER FUNCTIONS
     ------------------------------------------------------------ */

  function showStatus(message) {
    status.textContent = message;
    status.hidden = false;
  }

  function clearStatus() {
    status.textContent = "";
    status.hidden = true;
  }

  /*
    Accept ordinary HTTP(S) links, including relative image paths.

    This prevents unsupported link types from being placed in
    artwork images or purchase buttons.
  */
  function safeHttpUrl(value) {
    if (typeof value !== "string" || !value.trim()) {
      return null;
    }

    try {
      const url = new URL(value.trim(), window.location.href);

      if (url.protocol !== "https:" && url.protocol !== "http:") {
        return null;
      }

      return url.href;
    } catch {
      return null;
    }
  }

  function displayTitle(work) {
    return typeof work.title === "string" && work.title.trim()
      ? work.title.trim()
      : "Untitled work";
  }

  function displayAlt(work) {
    return typeof work.alt === "string" && work.alt.trim()
      ? work.alt.trim()
      : displayTitle(work);
  }

  /* ------------------------------------------------------------
     CREATE ONE ARTWORK CARD

     Text is inserted as text, rather than interpreted as HTML.
     A purchase link is created only when purchaseUrl is valid.
     ------------------------------------------------------------ */

  function createArtworkCard(work, index) {
    const card = document.createElement("article");
    card.className = "artwork-card";

    const heading = document.createElement("h2");
    heading.className = "artwork-card__title";
    heading.textContent = displayTitle(work);

    const imageUrl = safeHttpUrl(work.image);
    const thumbnailUrl = safeHttpUrl(work.thumbnail) || imageUrl;

    if (imageUrl && thumbnailUrl) {
      const imageButton = document.createElement("button");
      imageButton.type = "button";
      imageButton.className = "artwork-card__image-button";
      imageButton.setAttribute(
        "aria-label",
        `Open larger image: ${displayTitle(work)}`
      );

      const image = document.createElement("img");
      image.className = "artwork-card__image";
      image.src = thumbnailUrl;
      image.alt = displayAlt(work);
      image.loading = "lazy";
      image.decoding = "async";

      /*
        If a thumbnail cannot load, try the larger image once.
        If both fail, keep the card's title and description.
      */
      image.addEventListener("error", () => {
        if (image.src !== imageUrl) {
          image.src = imageUrl;
        } else {
          imageButton.disabled = true;
          imageButton.setAttribute(
            "aria-label",
            `Image unavailable: ${displayTitle(work)}`
          );
        }
      });

      imageButton.appendChild(image);

      imageButton.addEventListener("click", () => {
        openLightbox(index, imageButton);
      });

      card.appendChild(imageButton);
    } else {
      const unavailable = document.createElement("p");
      unavailable.className = "gallery-status";
      unavailable.textContent = "Image unavailable.";
      card.appendChild(unavailable);
    }

    card.appendChild(heading);

    if (typeof work.description === "string" && work.description.trim()) {
      const description = document.createElement("p");
      description.className = "artwork-card__description";
      description.textContent = work.description.trim();
      card.appendChild(description);
    }

    const purchaseUrl = safeHttpUrl(work.purchaseUrl);

    if (purchaseUrl) {
      const purchase = document.createElement("a");
      purchase.className = "artwork-card__purchase";
      purchase.href = purchaseUrl;
      purchase.textContent = "Order a Print";
      card.appendChild(purchase);
    }

    return card;
  }

  /* ------------------------------------------------------------
     LIGHTBOX

     Previous and Next wrap around the current category.

     The browser handles Escape for the native dialog. The close
     handler below returns focus to the image that opened it.
     ------------------------------------------------------------ */

  function updateLightbox() {
    const work = works[currentIndex];
    const imageUrl = safeHttpUrl(work.image);

    lightboxImage.removeAttribute("src");
    lightboxImage.alt = displayAlt(work);

    if (imageUrl) {
      lightboxImage.src = imageUrl;
    }

    lightboxCaption.textContent =
      `${displayTitle(work)} — ${currentIndex + 1} of ${works.length}`;

    const onlyOneWork = works.length < 2;
    previousButton.disabled = onlyOneWork;
    nextButton.disabled = onlyOneWork;
  }

  function openLightbox(index, openingButton) {
    if (!works[index] || !safeHttpUrl(works[index].image)) {
      return;
    }

    currentIndex = index;
    returnFocusTo = openingButton;
    updateLightbox();

    if (!lightbox.open) {
      lightbox.showModal();
    }

    closeButton.focus();
  }

  function moveLightbox(direction) {
    if (!works.length) {
      return;
    }

    currentIndex = (currentIndex + direction + works.length) % works.length;
    updateLightbox();
  }

  closeButton.addEventListener("click", () => {
    lightbox.close();
  });

  previousButton.addEventListener("click", () => {
    moveLightbox(-1);
  });

  nextButton.addEventListener("click", () => {
    moveLightbox(1);
  });

  lightbox.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveLightbox(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      moveLightbox(1);
    }
  });

  lightbox.addEventListener("close", () => {
    lightboxImage.removeAttribute("src");
    lightboxImage.alt = "";
    lightboxCaption.textContent = "";

    if (returnFocusTo && returnFocusTo.isConnected) {
      returnFocusTo.focus();
    }

    returnFocusTo = null;
  });

  /* ------------------------------------------------------------
     LOAD THE SELECTED GALLERY

     Example address:
       gallery.html?category=street

     The category must exist in CATEGORIES above.
     ------------------------------------------------------------ */

  async function loadGallery() {
    const params = new URLSearchParams(window.location.search);
    const categoryKey = params.get("category");
    const category = Object.prototype.hasOwnProperty.call(
      CATEGORIES,
      categoryKey
    )
      ? CATEGORIES[categoryKey]
      : null;

    if (!category) {
      title.textContent = "Gallery unavailable";
      showStatus(
        "This gallery could not be found. Return to the Archive to choose a category."
      );
      return;
    }

    title.textContent = category.title;
    intro.textContent = category.intro;
    document.title = `${category.title} — A WORTHLESS ENDEAVOR`;

    /*
      The homepage script will use this fragment to reopen the
      Archive at the appropriate section in a later step.
    */
    back.href = `index.html#${category.archiveSection}`;

    try {
      const response = await fetch(CATALOG_PATH);

      if (!response.ok) {
        throw new Error(`Catalog request failed: ${response.status}`);
      }

      const catalog = await response.json();

      if (!Array.isArray(catalog)) {
        throw new Error("The artwork catalog must contain an array.");
      }

      works = catalog.filter((work) => {
        return (
          work &&
          typeof work === "object" &&
          work.category === categoryKey
        );
      });

      grid.replaceChildren();

      if (!works.length) {
        showStatus("There are no works in this gallery yet.");
        return;
      }

      const fragment = document.createDocumentFragment();

      works.forEach((work, index) => {
        fragment.appendChild(createArtworkCard(work, index));
      });

      grid.appendChild(fragment);
      clearStatus();
    } catch (error) {
      console.error("Unable to load the artwork catalog:", error);

      showStatus(
        "The gallery could not be loaded. Please try again later."
      );
    }
  }

  loadGallery();
})();
