// Presentation-only, delegated to the real setup dialog and legal cell buttons.
const byId = id => document.getElementById(id);
byId("quick-guide").onclick = () => {
  byId(byId("cpuMode").classList.contains("active") ? "settings" : "cpuMode").click();
  byId("layout").value = "1";
  byId("starter").value = "0";
  byId("cpuLevel").value = "random";
  byId("guide-note").hidden = false;
};
