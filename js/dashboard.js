let rawData = window.DOMAIN_SAMPLE_DATA;
    const $ = (id) => document.getElementById(id);
    const norm = (v) => String(v ?? "").trim();
    const get = (r, ...keys) => {
      for (const k of keys) {
        if (r[k] !== undefined && r[k] !== null && norm(r[k]) !== "") {
          return r[k];
        }
      }
      return "";
    };

    function parseDate(v) {
      if (!v) return null;
      if (v instanceof Date) return isNaN(v) ? null : v;
      const s = norm(v);
      const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
      if (m) {
        const a = +m[1];
        const b = +m[2];
        const y = +m[3];
        const d = a > 12 ? new Date(y, b - 1, a) : b > 12 ? new Date(y, a - 1, b) : new Date(y, b - 1, a);
        return isNaN(d) ? null : d;
      }
      const d = new Date(s);
      return isNaN(d) ? null : d;
    }

    function dayDiff(d) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const x = new Date(d);
      x.setHours(0, 0, 0, 0);
      return Math.ceil((x - today) / 86400000);
    }

    function cleanRows(data) {
      if (!Array.isArray(data)) {
        throw new Error("Expected a JSON array of domain records.");
      }
      return data
        .filter((x) => x && typeof x === "object" && !Array.isArray(x))
        .map((r) => {
          const expiry = parseDate(get(r, "Expiry Date", "Expiry"));
          const status = norm(get(r, "Domain Status", "Status")) || "Unknown";
          const explicitRenewal = norm(get(r, "Renewal Status"));
          let renewal = explicitRenewal;
          if (expiry) {
            const n = dayDiff(expiry);
            if (n <= 0) renewal = "Expired";
            else if (n <= 30) renewal = "Renew Now";
            else if (n <= 90) renewal = "Renew Soon";
            else renewal = "Valid";
          }
          return {
            source: norm(get(r, "Source", "Project", "Project Name")) || "Unassigned",
            domain: norm(get(r, "Domain Names", "Domain Name", "Domain", "domain")),
            provider: norm(get(r, "Provider", "Registrar")) || "Unknown",
            priority: norm(get(r, "Priority")) || "Unspecified",
            status,
            renewal: renewal || "Unknown",
            auto: norm(get(r, "Domain Auto Renewal Status", "Auto Renewal", "Auto-Renewal")) || "Unknown",
            expiry,
            expiryText: expiry ? expiry.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" }) : "—",
            days: expiry ? dayDiff(expiry) : null,
            cost: get(r, "Domain Cost", "Cost")
          };
        })
        .filter((r) => r.domain);
    }

    let rows = cleanRows(rawData);

    function unique(key) {
      return [...new Set(rows.map((r) => r[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    }

    function fillSelect(id, values, allLabel) {
      const el = $(id);
      const old = el.value;
      el.innerHTML = "";
      const all = document.createElement("option");
      all.value = "All";
      all.textContent = allLabel;
      el.appendChild(all);
      values.forEach((v) => {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = v;
        el.appendChild(o);
      });
      el.value = values.includes(old) ? old : "All";
    }

    function populateFilters() {
      fillSelect("sourceFilter", unique("source"), "All sources");
      fillSelect("providerFilter", unique("provider"), "All providers");
      fillSelect("priorityFilter", unique("priority"), "All priorities");
      fillSelect("statusFilter", unique("status"), "All statuses");
      fillSelect("renewalFilter", unique("renewal"), "All renewal states");
    }

    const colors = {
      Active: "#42d392",
      Inactive: "#ff6b78",
      Pending: "#b69aff",
      Unknown: "#8ea0ba",
      Valid: "#42d392",
      "Renew Soon": "#f5b84b",
      "Renew Now": "#ff9b52",
      Expired: "#ff6b78"
    };

    const baseLayout = {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      font: { color: "#aebdd2", family: "Inter,system-ui,sans-serif", size: 11 },
      margin: { l: 42, r: 18, t: 12, b: 42 },
      showlegend: false,
      xaxis: { gridcolor: "#1e2b3d", zerolinecolor: "#1e2b3d", tickfont: { color: "#8ea0ba" } },
      yaxis: { gridcolor: "#1e2b3d", zerolinecolor: "#1e2b3d", tickfont: { color: "#8ea0ba" } },
      autosize: true
    };

    const config = { responsive: true, displayModeBar: false };

    function plot(id, data, layout = {}) {
      Plotly.react(id, data, { ...baseLayout, ...layout }, config);
    }

    function currentRows() {
      return rows.filter((r) =>
        ($("sourceFilter").value === "All" || r.source === $("sourceFilter").value) &&
        ($("providerFilter").value === "All" || r.provider === $("providerFilter").value) &&
        ($("priorityFilter").value === "All" || r.priority === $("priorityFilter").value) &&
        ($("statusFilter").value === "All" || r.status === $("statusFilter").value) &&
        ($("renewalFilter").value === "All" || r.renewal === $("renewalFilter").value)
      );
    }

    function countBy(data, key) {
      const o = {};
      data.forEach((r) => {
        o[r[key]] = (o[r[key]] || 0) + 1;
      });
      return o;
    }

    function render() {
      const data = currentRows();
      const total = data.length;
      const active = data.filter((r) => r.status.toLowerCase() === "active").length;
      const renew = data.filter((r) => r.days !== null && r.days > 0 && r.days <= 30).length;
      const expired = data.filter((r) => r.days !== null && r.days <= 0).length;
      const autoOff = data.filter((r) => r.auto.toLowerCase() === "off").length;

      $("kTotal").textContent = total.toLocaleString();
      $("kActive").textContent = active.toLocaleString();
      $("kRenew").textContent = renew.toLocaleString();
      $("kExpired").textContent = expired.toLocaleString();
      $("kAutoOff").textContent = autoOff.toLocaleString();

      $("activeSub").textContent = total ? `${Math.round((active / total) * 100)}% of current portfolio` : "No matching records";
      $("autoSub").textContent = total ? `${Math.round((autoOff / total) * 100)}% require manual attention` : "No matching records";
      $("recordCount").textContent = `${rows.length} RECORD${rows.length === 1 ? "" : "S"} LOADED`;

      const statuses = countBy(data, "status");
      const sKeys = Object.keys(statuses);
      plot(
        "statusChart",
        [{
          type: "pie",
          labels: sKeys,
          values: sKeys.map((k) => statuses[k]),
          hole: 0.68,
          sort: false,
          textinfo: "label+percent",
          textfont: { size: 11, color: "#edf3ff" },
          marker: { colors: sKeys.map((k) => colors[k] || "#668cff"), line: { color: "#101827", width: 3 } },
          hovertemplate: "%{label}: %{value}<extra></extra>"
        }],
        {
          margin: { l: 8, r: 8, t: 8, b: 8 },
          showlegend: true,
          legend: { orientation: "h", y: -0.08, font: { color: "#aebdd2", size: 10 } },
          annotations: [{
            text: `<b>${total}</b><br><span style="font-size:10px;color:#8ea0ba">DOMAINS</span>`,
            showarrow: false,
            font: { size: 20, color: "#edf3ff" }
          }]
        }
      );

      const windows = [
        { label: "Expired", n: data.filter((r) => r.days !== null && r.days <= 0).length },
        { label: "0–30 days", n: data.filter((r) => r.days !== null && r.days > 0 && r.days <= 30).length },
        { label: "31–60 days", n: data.filter((r) => r.days !== null && r.days > 30 && r.days <= 60).length },
        { label: "61–90 days", n: data.filter((r) => r.days !== null && r.days > 60 && r.days <= 90).length },
        { label: "90+ days", n: data.filter((r) => r.days !== null && r.days > 90).length },
        { label: "No expiry", n: data.filter((r) => r.days === null).length }
      ];
      plot(
        "expiryChart",
        [{
          type: "bar",
          x: windows.map((x) => x.label),
          y: windows.map((x) => x.n),
          marker: { color: ["#ff6b78", "#ff9b52", "#f5b84b", "#48d7e8", "#668cff", "#53647c"], cornerradius: 5 },
          text: windows.map((x) => x.n),
          textposition: "outside",
          cliponaxis: false,
          hovertemplate: "%{x}: %{y} domains<extra></extra>"
        }],
        {
          margin: { l: 35, r: 15, t: 18, b: 48 },
          yaxis: { ...baseLayout.yaxis, rangemode: "tozero", dtick: 1 },
          xaxis: { ...baseLayout.xaxis, tickangle: 0 }
        }
      );

      const providers = countBy(data, "provider");
      const pKeys = Object.keys(providers).sort((a, b) => providers[b] - providers[a]);
      plot(
        "providerChart",
        [{
          type: "bar",
          orientation: "h",
          y: pKeys,
          x: pKeys.map((k) => providers[k]),
          marker: { color: "#48d7e8", opacity: 0.88 },
          text: pKeys.map((k) => providers[k]),
          textposition: "outside",
          cliponaxis: false,
          hovertemplate: "%{y}: %{x} domains<extra></extra>"
        }],
        {
          margin: { l: 100, r: 25, t: 15, b: 30 },
          xaxis: { ...baseLayout.xaxis, rangemode: "tozero", dtick: 1 },
          yaxis: { ...baseLayout.yaxis, gridcolor: "rgba(0,0,0,0)" }
        }
      );

      const sources = countBy(data, "source");
      const srcKeys = Object.keys(sources).sort((a, b) => sources[b] - sources[a]);
      plot(
        "sourceChart",
        [{
          type: "bar",
          x: srcKeys,
          y: srcKeys.map((k) => sources[k]),
          marker: { color: "#8d83ff", opacity: 0.9 },
          text: srcKeys.map((k) => sources[k]),
          textposition: "outside",
          cliponaxis: false,
          hovertemplate: "%{x}: %{y} domains<extra></extra>"
        }],
        {
          margin: { l: 35, r: 20, t: 18, b: 48 },
          yaxis: { ...baseLayout.yaxis, rangemode: "tozero", dtick: 1 },
          xaxis: { ...baseLayout.xaxis, tickangle: -15 }
        }
      );

      const watch = [...data].sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity));
      $("watchCount").textContent = `${watch.length} DOMAIN${watch.length === 1 ? "" : "S"}`;

      const tbody = $("domainRows");
      tbody.innerHTML = "";
      if (!watch.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty">No domains match the selected filters.</td></tr>';
      }

      watch.forEach((r) => {
        const tr = document.createElement("tr");
        const renewalClass = r.renewal.toLowerCase().includes("expired")
          ? "expired"
          : r.renewal.toLowerCase().includes("now")
          ? "now"
          : r.renewal.toLowerCase().includes("soon")
          ? "soon"
          : "valid";
        const statusClass = r.status.toLowerCase() === "active"
          ? "active"
          : r.status.toLowerCase() === "inactive"
          ? "inactive"
          : "pending";

        const vals = [
          ["domain", r.domain],
          ["source", r.source],
          ["provider", r.provider],
          ["priority", r.priority],
          ["expiry", r.expiryText],
          ["days", r.days === null ? "—" : r.days < 0 ? `${Math.abs(r.days)} overdue` : r.days === 0 ? "Today" : r.days],
          ["renewal", r.renewal],
          ["auto", r.auto]
        ];

        vals.forEach(([key, val]) => {
          const td = document.createElement("td");
          if (key === "domain") td.className = "domain";
          if (key === "renewal" || key === "auto" || key === "priority" || key === "status") {
            const s = document.createElement("span");
            s.className = "tag " + (key === "renewal" ? renewalClass : key === "status" ? statusClass : "");
            s.textContent = val;
            td.appendChild(s);
          } else {
            td.textContent = val;
          }
          tr.appendChild(td);
        });

        tbody.appendChild(tr);
      });
    }

    ["sourceFilter", "providerFilter", "priorityFilter", "statusFilter", "renewalFilter"].forEach((id) => {
      $(id).addEventListener("change", render);
    });

    function showNotice(msg) {
      $("notice").style.display = "block";
      $("notice").textContent = msg;
    }

    $("fileInput").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const next = cleanRows(parsed);
        if (!next.length) {
          throw new Error("No usable domain records found. Check that each record includes a Domain Names field.");
        }
        rawData = parsed;
        rows = next;
        populateFilters();
        render();
        $("updatedAt").textContent = `Imported ${file.name} · ${new Date().toLocaleString()}`;
        $("notice").style.display = "none";
      } catch (err) {
        showNotice(`Import failed: ${err.message}`);
      }
      e.target.value = "";
    });

    populateFilters();
    render();

    window.addEventListener("resize", () => {
      ["statusChart", "expiryChart", "providerChart", "sourceChart"].forEach((id) => {
        const el = $(id);
        if (el && el.data) Plotly.Plots.resize(el);
      });
    });
