if (!customElements.get("launch-countdown")) {
  customElements.define(
    "launch-countdown",
    class extends HTMLElement {
      connectedCallback() {
        this.end = Date.parse(this.dataset.end);
        this.tiles = this.querySelector("[data-tiles]");
        if (!this.end || !this.tiles) return;
        this.setUpReminder();
        this.tiles.hidden = false;
        this.timer = setInterval(() => this.tick(), 1000);
        this.tick();
      }
      disconnectedCallback() {
        clearInterval(this.timer);
      }
      setText(selector, text) {
        const node = this.querySelector(selector);
        if (node) node.textContent = text;
      }
      tick() {
        const left = Math.max(0, Math.floor((this.end - Date.now()) / 1000));
        const pad = (number) => String(number).padStart(2, "0");
        this.setText("[data-days]", pad(Math.floor(left / 86400)));
        this.setText("[data-hours]", pad(Math.floor(left / 3600) % 24));
        this.setText("[data-minutes]", pad(Math.floor(left / 60) % 60));
        this.setText("[data-seconds]", pad(left % 60));
        if (left > 0) return;
        clearInterval(this.timer);
        this.setText("[data-title]", "We're LIVE!");
        this.setText("[data-note]", "Refresh this page to shop");
        const remind = this.querySelector("[data-remind]");
        if (remind) remind.hidden = true;
      }
      setUpReminder() {
        const button = this.querySelector("[data-ics]");
        // Browsers inside Instagram, Facebook and TikTok cannot save calendar files, so only Google is offered there.
        if (!button || /Instagram|FBAN|FBAV|TikTok|musical_ly/i.test(navigator.userAgent)) return;
        button.hidden = false;
        button.onclick = () => this.saveCalendarFile(button.dataset.shopUrl);
      }
      saveCalendarFile(shopUrl) {
        const live = "https://www.instagram.com/seonma_shin/";
        const file = [
          "BEGIN:VCALENDAR",
          "VERSION:2.0",
          "PRODID:-//Okmaya//Launch//EN",
          "BEGIN:VEVENT",
          "UID:japchae-launch-20270107@okmayaofficial.com",
          "DTSTAMP:20270101T000000Z",
          "DTSTART:20270107T120000Z",
          "DTEND:20270107T130000Z",
          "SUMMARY:Okmaya Japchae Launch LIVE",
          `DESCRIPTION:Watch LIVE on Instagram\\n${live}`,
          `LOCATION:${live}`,
          `URL:${shopUrl}`,
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          "DESCRIPTION:Okmaya Japchae Launch LIVE",
          "TRIGGER:-PT15M",
          "END:VALARM",
          "END:VEVENT",
          "END:VCALENDAR",
          "",
        ].join("\r\n");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([file], { type: "text/calendar" }));
        link.download = "okmaya-japchae-live.ics";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }
    }
  );
}
