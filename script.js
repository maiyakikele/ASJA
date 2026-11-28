const schoolEmail = "asja@gmail.com";
document.getElementById("year").textContent = new Date().getFullYear();
const toggle = document.querySelector(".menu-toggle"), nav = document.querySelector(".main-nav");
toggle.addEventListener("click", () => { const open = nav.classList.toggle("open"); toggle.setAttribute("aria-expanded", open); });
nav.querySelectorAll("a").forEach(a => a.addEventListener("click", () => { nav.classList.remove("open"); toggle.setAttribute("aria-expanded", false); }));
document.getElementById("enquiry-form").addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target, body = "Name: " + f.name.value + "\nEmail: " + f.email.value + "\n\n" + f.message.value;
  location.href = "mailto:" + schoolEmail + "?subject=" + encodeURIComponent("Enquiry: " + f.subject.value) + "&body=" + encodeURIComponent(body);
});
