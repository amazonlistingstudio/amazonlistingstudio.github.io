(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Research evidence should lead into the workflow. */
  var research = document.getElementById("research");
  var process = document.getElementById("process");
  if (research && process && process.parentNode) {
    process.parentNode.insertBefore(research, process);
  }

  /* nav border once scrolled */
  var nav = document.getElementById("nav");
  if (nav) {
    var onScroll = function () {
      nav.classList.toggle("stuck", window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* reveal on first appearance, once */
  var items = document.querySelectorAll(".rv");
  if (reduce || !("IntersectionObserver" in window)) {
    items.forEach(function (el) { el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.05 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* A+ panels scroll inside themselves, so they get their own visible rail:
     macOS hides overlay scrollbars at rest and the affordance was being missed */
  document.querySelectorAll(".aplus-item").forEach(function (item) {
    var frame = item.querySelector(".aplus-frame");
    var thumb = item.querySelector(".aplus-rail i");
    if (!frame || !thumb) return;

    var rail = item.querySelector(".aplus-rail");

    var sync = function () {
      var travel = frame.scrollHeight - frame.clientHeight;
      /* the first run happens before the tall image has loaded, when there is
         nothing to scroll yet; the rail has to come back once there is */
      rail.style.display = travel <= 0 ? "none" : "";
      if (travel <= 0) return;
      var ratio = frame.clientHeight / frame.scrollHeight;
      var pct = frame.scrollTop / travel;
      thumb.style.height = Math.max(12, ratio * 100).toFixed(1) + "%";
      thumb.style.top = (pct * (100 - Math.max(12, ratio * 100))).toFixed(1) + "%";
      item.classList.toggle("scrolled", frame.scrollTop > 24);
    };

    frame.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    frame.querySelectorAll("img").forEach(function (img) { img.addEventListener("load", sync); });
    sync();
  });

  /* Illustrative relative lift, independent of the case studies. */
  var calcSessions = document.getElementById("in-sessions");
  if (calcSessions) {
    var LIFT = 0.13;
    var calcCvr = document.getElementById("in-cvr");
    var calcPrice = document.getElementById("in-price");
    var money = function (n) {
      return "$" + Math.round(n).toLocaleString("en-US");
    };
    var runCalc = function () {
      var sessions = +calcSessions.value;
      var cvr = +calcCvr.value / 10;
      var price = +calcPrice.value;
      var now = sessions * (cvr / 100) * price;
      var after = now * (1 + LIFT);

      document.getElementById("c-sessions").textContent = sessions.toLocaleString("en-US");
      document.getElementById("c-cvr").textContent = cvr.toFixed(1) + "%";
      document.getElementById("c-price").textContent = money(price);
      document.getElementById("o-now").textContent = money(now);
      document.getElementById("o-after").textContent = money(after);
      document.getElementById("o-gap").textContent = money(after - now);
      document.getElementById("o-year").textContent = money((after - now) * 12) + " a year";
    };
    [calcSessions, calcCvr, calcPrice].forEach(function (el) {
      el.addEventListener("input", runCalc);
    });
    runCalc();
  }

  /* Insert the case files only when their viewer opens. */
  var viewer = document.querySelector(".report-viewer");
  if (viewer && viewer.showModal) {
    var box = viewer.querySelector(".report-scroll");
    var content = viewer.querySelector(".report-content");
    var title = viewer.querySelector("h2");
    var zoom = viewer.querySelector(".report-zoom");

    function setZoom(active) {
      content.classList.toggle("magnified", active);
      zoom.textContent = active ? "Fit width" : "Zoom in";
      zoom.setAttribute("aria-pressed", String(active));
    }
    function openStudy(link) {
      var template = document.getElementById(link.dataset.panels || "");
      var name = link.dataset.preview;
      title.textContent = name;
      content.className = "report-content";
      content.replaceChildren();
      if (template) {
        content.append(template.content.cloneNode(true));
        content.classList.add(template.id);
      } else {
        var image = new Image();
        image.alt = name;
        image.src = link.href;
        content.append(image);
        if (!link.classList.contains("artwork")) content.classList.add("metrics");
        if (link.href.includes("caps-design")) content.classList.add("single-cap");
      }
      setZoom(false);
      viewer.showModal();
      box.scrollTo(0, 0);
    }

    document.querySelectorAll("[data-preview]").forEach(function (link) {
      link.addEventListener("click", function (event) {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openStudy(link);
      });
    });
    function toggleZoom(event) {
      var isZoomed = content.classList.contains("magnified");
      var area = box.getBoundingClientRect();
      var x = event.target.closest(".report-content") ? event.clientX - area.left : area.width / 2;
      var y = event.target.closest(".report-content") ? event.clientY - area.top : area.height / 2;
      var pointX = (box.scrollLeft + x - content.offsetLeft) / content.offsetWidth;
      var pointY = (box.scrollTop + y - content.offsetTop) / content.offsetHeight;
      setZoom(!isZoomed);
      box.scrollTo(content.offsetLeft + pointX * content.offsetWidth - x,
                   content.offsetTop + pointY * content.offsetHeight - y);
    }
    zoom.addEventListener("click", toggleZoom);
    content.addEventListener("click", function (event) {
      if (event.target.tagName === "IMG") toggleZoom(event);
    });
    box.addEventListener("click", function (event) {
      if (event.target === box) viewer.close();
    });
    viewer.addEventListener("close", function () {
      content.replaceChildren();
    });
  }


  /* accent preview switcher, temporary review tool */
  var sw = document.getElementById("sw");
  if (sw) {
    var saved = null;
    try { saved = localStorage.getItem("deyarts-accent"); } catch (err) { saved = null; }
    var apply = function (name) {
      if (name && name !== "blue") document.documentElement.setAttribute("data-accent", name);
      else document.documentElement.removeAttribute("data-accent");
      sw.querySelectorAll("button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.a === (name || "blue")));
      });
      try { localStorage.setItem("deyarts-accent", name || "blue"); } catch (err) {}
    };
    if (saved) apply(saved);
    sw.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (b) apply(b.dataset.a);
    });
  }

  /* click any portfolio slide to inspect the full-resolution artwork */
  var zoomImages = Array.prototype.slice.call(document.querySelectorAll(
    ".caseset-grid .zoomer img, .slots .slot-shot img"
  ));
  if (zoomImages.length) {
    var lightbox = document.createElement("div");
    lightbox.className = "slide-lightbox";
    lightbox.setAttribute("role", "dialog");
    lightbox.setAttribute("aria-modal", "true");
    lightbox.setAttribute("aria-label", "Expanded listing slide");
    lightbox.innerHTML = '<button type="button" aria-label="Close image">\u00d7</button><img alt="">';
    document.body.appendChild(lightbox);

    var largeImage = lightbox.querySelector("img");
    var closeButton = lightbox.querySelector("button");
    var previousFocus = null;

    var fullSource = function (src) {
      return src.replace(/-sm(?=\.[a-z]+(?:\?|$))/i, "");
    };
    var closeLightbox = function () {
      lightbox.classList.remove("is-open");
      document.body.classList.remove("lightbox-open");
      if (previousFocus) previousFocus.focus();
    };
    var openLightbox = function (thumb) {
      previousFocus = thumb;
      var original = thumb.currentSrc || thumb.src;
      var full = fullSource(original);
      largeImage.alt = thumb.alt || "Expanded listing slide";
      largeImage.onerror = function () {
        largeImage.onerror = null;
        largeImage.src = original;
      };
      largeImage.src = full;
      lightbox.classList.add("is-open");
      document.body.classList.add("lightbox-open");
      closeButton.focus();
    };

    zoomImages.forEach(function (img) {
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.setAttribute("aria-label", (img.alt || "Listing slide") + ". Open full size");
      img.addEventListener("click", function () { openLightbox(img); });
      img.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openLightbox(img);
        }
      });
    });
    closeButton.addEventListener("click", closeLightbox);
    lightbox.addEventListener("click", function (e) {
      if (e.target === lightbox) closeLightbox();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && lightbox.classList.contains("is-open")) closeLightbox();
    });
  }
})();
