"use client";

import { FormEvent, useEffect, useState } from "react";

const bookingOptions = [
  {
    id: "full-property",
    title: "The complete property",
    detail: "Hall, lawn, 7 rooms & dormitory",
  },
  {
    id: "rooms",
    title: "Guest rooms",
    detail: "Choose from 1–7 rooms",
  },
  {
    id: "dormitory",
    title: "Dormitory",
    detail: "A shared stay for your group",
  },
  {
    id: "hall",
    title: "Full banquet hall",
    detail: "60 × 100 ft of celebration space",
  },
  {
    id: "half-hall",
    title: "Half banquet hall",
    detail: "A more intimate hall setup",
  },
  {
    id: "lawn",
    title: "The garden lawn",
    detail: "20,000 sq ft of open-air space",
  },
];

const features = [
  {
    number: "01",
    title: "Room to celebrate",
    text: "A generous 60 × 100 ft banquet hall, ready to be dressed for your occasion.",
  },
  {
    number: "02",
    title: "Under open skies",
    text: "20,000 sq ft of lawn, with the option to extend your celebration up to 30,000 sq ft.",
  },
  {
    number: "03",
    title: "Stay a little longer",
    text: "Eight comfortable rooms and a dormitory make it easy for everyone to feel at home.",
  },
];

export default function Home() {
  const [isMobile, setIsMobile] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [roomCount, setRoomCount] = useState(1);
  const [extendedLawn, setExtendedLawn] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const hasLawn =
    selected.includes("lawn") || selected.includes("full-property");

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const updateIsMobile = (event?: MediaQueryListEvent) => {
      setIsMobile(event ? event.matches : mediaQuery.matches);
    };

    updateIsMobile();
    mediaQuery.addEventListener("change", updateIsMobile);

    return () => {
      mediaQuery.removeEventListener("change", updateIsMobile);
    };
  }, []);

  function toggleSelection(id: string, checked: boolean) {
    setSelected((current) => {
      if (id === "full-property") {
        return checked ? [id] : current.filter((value) => value !== id);
      }

      const withoutFull = current.filter((value) => value !== "full-property");
      if (!checked) {
        return withoutFull.filter((value) => value !== id);
      }

      return withoutFull.includes(id) ? withoutFull : [...withoutFull, id];
    });
  }

  function applyStartDate(value: string) {
    setStartDate(value);
    if (!endDate || endDate < value) {
      setEndDate(value);
    }
  }

  function applyEndDate(value: string) {
    setEndDate(value);
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSubmitting(true);
    setMessage("");
    const formData = new FormData(form);

    const startDateValue = String(formData.get("startDate") || "");
    const endDateValue = String(formData.get("endDate") || "");
    const startTimeValue = "12:00";
    const endTimeValue = endDateValue === startDateValue ? "23:59" : "10:00";

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          email: formData.get("email"),
          phone: formData.get("phone"),
          eventDate: formData.get("eventDate"),
          startDate: formData.get("startDate"),
          startTime: startTimeValue,
          endDate: formData.get("endDate"),
          endTime: endTimeValue,
          guests: formData.get("guests"),
          selections: selected,
          roomCount: selected.includes("rooms") ? roomCount : 0,
          extendedLawn: hasLawn && extendedLawn,
          notes: formData.get("notes"),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "We couldn't send your request. Please try again.",
        );
      setMessage(
        "Thank you — your booking enquiry is with us. We’ll be in touch soon.",
      );
      form.reset();
      setSelected([]);
      setRoomCount(1);
      setExtendedLawn(false);
      setStartDate("");
      setEndDate("");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main>
      <header
        className={`${
          isMobile
            ? "absolute z-50 top-0 w-screen flex flex-col justify-center"
            : "site-header"
        }`}
      >
        <a
          className={`${
            isMobile
              ? "flex flex-col justify-center items-center h-40 w-full bg-black/30 backdrop-blur-md"
              : "flex gap-4"
          }`}
          href="#home"
          aria-label="The Royal Dot home"
        >
          {isMobile ? (
            <img
              className=""
              src="/brandmark.png"
              alt="The Royal Dot"
              width={200}
              // height={48}
            />
          ) : (
            <img
              className=""
              src="/brandmark.png"
              alt="The Royal Dot"
              width={48}
              // height={48}
            />
          )}
          <span
            className={`${
              isMobile ? "text-white" : "text-black text-nowrap flex flex-col"
            }`}
          >
            <strong hidden={isMobile}>THE ROYAL DOT</strong>
            <small hidden={isMobile}>BANQUET & RESORT</small>
          </span>
        </a>
        <nav hidden={isMobile} className="text-black flex gap-4">
          <a href="#spaces">The spaces</a>
          <a href="#experience">The experience</a>
          <a href="#stay">Stay with us</a>
          <a href="#enquire">Book Now</a>
        </nav>
        {/* <a className="header-cta" href="#enquire">
          Plan your event <span aria-hidden="true">↗</span>
        </a> */}
      </header>

      <section className="hero" id="home">
        <div className="hero-image" />
        <div className="hero-shade" />
        <div className="hero-content">
          <p className="eyebrow hero-eyebrow">
            <span /> PILIBHIT, UTTAR PRADESH
          </p>
          <h1>
            Make room
            <br />
            for <em>memories.</em>
          </h1>
          <p className="hero-intro">
            A place for your people, your traditions, and the moments you’ll
            talk about for years.
          </p>
          <a className="button button-light" href="#spaces">
            Discover the venue <span aria-hidden="true">↓</span>
          </a>
        </div>
        <div className="hero-caption">
          <span>01 — 04</span>
          <span>A celebration, beautifully yours</span>
        </div>
        <div className="hero-side-note">GATHER WELL · CELEBRATE FULLY</div>
      </section>

      <section
        className={`${isMobile ? "h-full pt-20 pb-20 flex flex-col justify-center gap-20 pl-2 pr-2" : "intro-section"}`}
        id="experience"
      >
        <div className={`${isMobile ? "intro-label pl-6" : "intro-label"}`}>
          <span className="eyebrow">A PLACE TO COME TOGETHER</span>
          <span className="ornament">✳</span>
        </div>
        <div className="intro-copy">
          <h2>
            Some days deserve
            <br />a place <em>of their own.</em>
          </h2>
          <p>
            At The Royal Dot, there’s space for every kind of gathering. A grand
            hall for the big entrance, a garden lawn for evenings under the
            stars, and welcoming rooms for the people who make it all matter.
          </p>
          <a className="text-link" href="#enquire">
            Let’s make it yours <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="intro-stats">
          <div>
            <strong>20,000</strong>
            <span>sq ft of garden lawn</span>
          </div>
          <div>
            <strong>60 × 100</strong>
            <span>ft banquet hall</span>
          </div>
          <div>
            <strong>7 + 1</strong>
            <span>rooms & dormitory</span>
          </div>
        </div>
      </section>

      <section
        className={`${isMobile ? "flex flex-col gap-10" : "spaces-section"}`}
        id="spaces"
      >
        <div
          className={`${isMobile ? "section-heading pl-6" : "section-heading"}`}
        >
          <div>
            <span className="eyebrow">ROOM FOR EVERY OCCASION</span>
            <h2>
              Find your <em>setting.</em>
            </h2>
          </div>
          <p>
            Book a single space, bring a few together, or make the whole
            property your own.
          </p>
        </div>
        <div className={`${isMobile ? "flex flex-col gap-10" : "spaces-grid"}`}>
          <article className="space-card space-hall">
            <div className="space-photo">
              <span className="space-index">01 / THE HALL</span>
            </div>
            <div className="space-info">
              <div>
                <h3>The banquet hall</h3>
                <p>60 × 100 ft · Full or half-hall bookings</p>
              </div>
              <a href="#enquire" aria-label="Enquire about the banquet hall">
                ↗
              </a>
            </div>
          </article>
          <article className="space-card space-lawn">
            <div className="space-photo">
              <span className="space-index">02 / THE LAWN</span>
            </div>
            <div className="space-info">
              <div>
                <h3>The garden lawn</h3>
                <p>20,000 sq ft · Expandable to 30,000 sq ft</p>
              </div>
              <a href="#enquire" aria-label="Enquire about the garden lawn">
                ↗
              </a>
            </div>
          </article>
          <article className="space-card space-stay" id="stay">
            <div className="space-photo">
              <span className="space-index">03 / YOUR STAY</span>
            </div>
            <div className="space-info">
              <div>
                <h3>Rooms & dormitory</h3>
                <p>Eight rooms and a dormitory for your guests</p>
              </div>
              <a href="#enquire" aria-label="Enquire about rooms and dormitory">
                ↗
              </a>
            </div>
          </article>
        </div>
      </section>

      <section
        className={`${isMobile ? "flex flex-col-reverse gap-10" : "details-section"}`}
      >
        <div
          className="details-photo"
          role="img"
          aria-label="A quiet garden retreat"
        />
        <div className="details-copy">
          <span className="eyebrow">THOUGHTFULLY MADE FOR HOSTING</span>
          <h2>
            The little things
            <br />
            make a <em>big day.</em>
          </h2>
          <p>
            From the first arrival to the last goodbye, the practical details
            are taken care of — so you can be right where you belong.
          </p>
          <div className="feature-list">
            {features.map((feature) => (
              <div className="feature-item" key={feature.number}>
                <span>{feature.number}</span>
                <div>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="amenities">
        <span className="eyebrow">MADE FOR HOSTS, WELCOMING FOR EVERYONE</span>
        <div className="amenity-grid">
          <div>
            <span className="amenity-icon">⌂</span>
            <h3>Arrive with ease</h3>
            <p>
              Ample car parking and a dedicated boarding & deboarding porch.
            </p>
          </div>
          <div>
            <span className="amenity-icon">♨</span>
            <h3>Ready for the feast</h3>
            <p>
              A spacious kitchen to support food preparation for your event.
            </p>
          </div>
          <div>
            <span className="amenity-icon">☼</span>
            <h3>Find a quiet moment</h3>
            <p>
              A meditation garden offers a peaceful pause between celebrations.
            </p>
          </div>
        </div>
      </section>

      <section
        className={isMobile ? "flex flex-col " : "booking-section"}
        id="enquire"
      >
        <div className="booking-intro">
          <span className="eyebrow">YOUR DAY, YOUR WAY</span>
          <h2>
            Let’s start
            <br />
            with <em>a date.</em>
          </h2>
          <p>
            Tell us a little about your celebration. Our team will get back to
            you to discuss the spaces, timings, and details.
          </p>
          <div className="address-block">
            <span className="eyebrow">COME FIND US</span>
            <p>
              Gata No. 350, Sirsa Road, Puranpur,
              <br />
              District Pilibhit, Uttar Pradesh 262122
            </p>
          </div>
        </div>
        <form className="booking-form" onSubmit={submitBooking}>
          <h3>Make an enquiry</h3>
          <p className="form-note">A few details are all we need to begin.</p>
          <div className="field-row">
            <label>
              Your name
              <input
                name="name"
                autoComplete="name"
                placeholder="How should we address you?"
                required
              />
            </label>
            <label>
              Phone number
              <input
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+91"
                required
              />
            </label>
          </div>
          <div className="field-row">
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </label>
          </div>
          <div className="field-row">
            <label>
              Event start date
              <input
                name="startDate"
                type="date"
                value={startDate}
                onChange={(event) => applyStartDate(event.target.value)}
                required
              />
            </label>
          </div>
          <div className="field-row">
            <label>
              Event end date
              <input
                name="endDate"
                type="date"
                min={startDate || undefined}
                value={endDate}
                onChange={(event) => applyEndDate(event.target.value)}
                required
              />
            </label>
          </div>
          <label>
            Approximate number of guests
            <input
              name="guests"
              type="number"
              min="1"
              max="10000"
              placeholder="e.g. 250"
              required
            />
          </label>
          <fieldset className="booking-choices">
            <legend>Which spaces are you interested in?</legend>
            {/* {selected.includes("rooms") && (
              <label className="room-count-choice">
                Number of rooms required
                <input
                  type="number"
                  min="1"
                  max="8"
                  value={roomCount}
                  onChange={(event) => {
                    const count = Number(event.target.value);
                    setRoomCount(Math.max(1, Math.min(7, count || 1)));
                  }}
                  required
                />
                <small>Choose between 1 and 7 rooms.</small>
              </label>
            )} */}
            <div className="choices-grid">
              {bookingOptions.map((option) => (
                <label
                  className={`choice-card ${
                    selected.includes(option.id) ? "is-selected" : ""
                  }`}
                  key={option.id}
                >
                  <input
                    type="checkbox"
                    name="selections"
                    value={option.id}
                    checked={selected.includes(option.id)}
                    onChange={(event) =>
                      toggleSelection(option.id, event.target.checked)
                    }
                  />
                  <span className="choice-check" aria-hidden="true">
                    {selected.includes(option.id) ? "✓" : ""}
                  </span>

                  {selected.includes("rooms") && option.id === "rooms" ? (
                    <div className="flex justify-between items-center gap-2 w-full">
                      {/* {roomCount} */}
                      <input
                        autoFocus
                        className="room-count-input"
                        type="number"
                        min="1"
                        max="7"
                        value={roomCount}
                        onChange={(event) => {
                          const count = Number(event.target.value);
                          setRoomCount(Math.max(1, Math.min(7, count || 1)));
                        }}
                        required
                      />
                      {roomCount} Rooms Selected{" "}
                      <span className="text-xs">use Up/Down arrows</span>
                    </div>
                  ) : (
                    <span>
                      <strong>{option.title}</strong>
                      <small>{option.detail}</small>
                    </span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
          <label className={`addon-choice ${!hasLawn ? "is-disabled" : ""}`}>
            <input
              type="checkbox"
              checked={hasLawn && extendedLawn}
              disabled={!hasLawn}
              onChange={(event) => setExtendedLawn(event.target.checked)}
            />
            <span>
              <strong>Extended lawn (up to 30,000 sq ft)</strong>
              <small>Available as an add-on with a lawn booking.</small>
            </span>
          </label>

          <label>
            Anything else we should know?
            <textarea
              name="notes"
              rows={3}
              placeholder="Occasion, timings, special requests..."
            />
          </label>
          <button
            className="button button-dark"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Sending your enquiry…" : "Send booking enquiry"}{" "}
            <span aria-hidden="true">↗</span>
          </button>
          {message && (
            <p className="form-message" role="status">
              {message}
            </p>
          )}
          <p className="privacy-note">
            This is an enquiry, not a confirmed reservation. We’ll contact you
            to confirm availability.
          </p>
        </form>
      </section>

      <footer className="site-footer">
        <div className="footer-bottom">
          <span>© The Royal Dot</span>
          <span>350, Sirsa Road, Puranpur, Pilibhit · Uttar Pradesh</span>
        </div>
      </footer>
    </main>
  );
}
