// ===================== ภาพประกอบ (SVG) ใช้ร่วมกันทั้งหน้าลูกค้าและหลังบ้าน =====================
// คืนค่าเป็นสตริง SVG ที่สร้างจากค่าคงที่เท่านั้น (ไม่มีข้อมูลจากฐานข้อมูลอยู่ข้างใน) จึงแทรกลง innerHTML ได้
const Art = (() => {
  const FUR = {
    dog: ["#D49A5A", "#9C6430"], cat: ["#A39C95", "#615A54"], rabbit: ["#F1E6D6", "#C7B196"],
    bird: ["#F2C14E", "#D98E1E"], hamster: ["#E8B47C", "#B9823F"], other: ["#9DB8B0", "#5E7F76"],
  };

  // หน้าสัตว์เลี้ยงแบบเรขาคณิต ตามประเภทในตาราง pets.type
  function pet(type, attrs = "") {
    const c = FUR[type] || FUR.other;
    if (type === "bird") return `<svg ${attrs} viewBox="0 0 64 64" aria-hidden="true"><circle cx="30" cy="36" r="19" fill="${c[0]}"/><path d="M46 31 L58 36 L46 41Z" fill="#E8742A"/><path d="M15 40 Q26 56 38 43 Q27 45 15 40Z" fill="${c[1]}"/><path d="M26 17 Q30 9 34 17" stroke="${c[1]}" stroke-width="3" fill="none"/><circle cx="37" cy="31" r="2.8" fill="#1b1b1b"/></svg>`;
    let ears = "", extra = "";
    if (type === "dog") ears = `<ellipse cx="14" cy="31" rx="7" ry="13" fill="${c[1]}" transform="rotate(20 14 31)"/><ellipse cx="50" cy="31" rx="7" ry="13" fill="${c[1]}" transform="rotate(-20 50 31)"/>`;
    if (type === "cat") { ears = `<path d="M13 28 L17 7 L30 19Z M51 28 L47 7 L34 19Z" fill="${c[1]}"/>`; extra = `<path d="M8 40h12M9 45l11-2M56 40H44M55 45l-11-2" stroke="${c[1]}" stroke-width="1.4"/>`; }
    if (type === "rabbit") ears = `<ellipse cx="24" cy="15" rx="5.5" ry="15" fill="${c[0]}" stroke="${c[1]}" stroke-width="2"/><ellipse cx="40" cy="15" rx="5.5" ry="15" fill="${c[0]}" stroke="${c[1]}" stroke-width="2"/>`;
    if (type === "hamster") { ears = `<circle cx="17" cy="21" r="6.5" fill="${c[1]}"/><circle cx="47" cy="21" r="6.5" fill="${c[1]}"/>`; extra = `<circle cx="18" cy="43" r="4" fill="#F4A3A3" opacity=".7"/><circle cx="46" cy="43" r="4" fill="#F4A3A3" opacity=".7"/>`; }
    return `<svg ${attrs} viewBox="0 0 64 64" aria-hidden="true">${ears}<circle cx="32" cy="37" r="19" fill="${c[0]}"/><ellipse cx="32" cy="45" rx="9" ry="6.5" fill="#fff" opacity=".5"/><circle cx="25" cy="34" r="2.7" fill="#1b1b1b"/><circle cx="39" cy="34" r="2.7" fill="#1b1b1b"/><path d="M29.5 41.5h5l-2.5 3z" fill="#3a2a22"/>${extra}</svg>`;
  }

  // ภาพภายในห้อง เลือกจาก pet_group และชื่อประเภทห้อง (Deluxe = ห้องใหญ่มีหน้าต่างบานใหญ่)
  function room(r, petType) {
    const g = r.pet_group, deluxe = /deluxe/i.test(r.room_type || "");
    const who = petType || (g === "dog" ? "dog" : g === "cat" ? "cat" : "rabbit");
    let f = "";
    if (g === "dog" && !deluxe) f = `<rect x="138" y="22" width="40" height="30" rx="3" fill="#fff"/><path d="M158 22v30" stroke="#BAC6EE" stroke-width="3"/><ellipse cx="36" cy="94" rx="15" ry="5" fill="#1D3FD1"/>`;
    if (g === "dog" && deluxe) f = `<rect x="124" y="14" width="58" height="46" rx="3" fill="#fff"/><path d="M153 14v46M124 37h58" stroke="#BAC6EE" stroke-width="3"/><rect x="22" y="56" width="12" height="32" rx="2" fill="#BAC6EE"/><circle cx="28" cy="48" r="15" fill="#5E9C6B"/><circle cx="36" cy="40" r="9" fill="#78B585"/>`;
    if (g === "cat") f = `<rect x="14" y="30" width="48" height="8" rx="2" fill="#BAC6EE"/><rect x="38" y="38" width="5" height="50" fill="#BAC6EE"/><rect x="140" y="52" width="48" height="8" rx="2" fill="#BAC6EE"/><rect x="162" y="60" width="5" height="28" fill="#BAC6EE"/><circle cx="160" cy="30" r="9" fill="#fff"/>`;
    const cage = g === "small"
      ? `<g stroke="#BAC6EE" stroke-width="3">${[...Array(9)].map((_, i) => `<line x1="${28 + i * 18}" y1="16" x2="${28 + i * 18}" y2="88"/>`).join("")}</g><rect x="22" y="10" width="156" height="9" rx="4" fill="#BAC6EE"/>` : "";
    return `<svg class="room-art" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="200" height="120" fill="#E7ECFB"/><rect y="88" width="200" height="32" fill="#BAC6EE" opacity=".5"/>${f}<ellipse cx="100" cy="99" rx="44" ry="11" fill="#1D3FD1" opacity=".9"/>${pet(who, 'x="68" y="42" width="64" height="64"')}${cage}</svg>`;
  }

  const PAW = '<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="21.5" rx="7" ry="6"/><circle cx="7.5" cy="13" r="3"/><circle cx="12.5" cy="7.5" r="3"/><circle cx="19.5" cy="7.5" r="3"/><circle cx="24.5" cy="13" r="3"/></svg>';

  return { pet, room, PAW };
})();
