import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js"
import { getFirestore, doc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js"

const firebaseConfig = {
    apiKey: "AIzaSyAZsBvyg9LV72Qv1_bwXKvISJ72rBRD4E8",
    authDomain: "basquet-al-dia.firebaseapp.com",
    projectId: "basquet-al-dia",
    storageBucket: "basquet-al-dia.firebasestorage.app",
    messagingSenderId: "31463533110",
    appId: "1:31463533110:web:edb2442f9403af8064c697",
    measurementId: "G-FLCRWB0RRP"
}

const app = initializeApp(firebaseConfig)
const dbFire = getFirestore(app)
const defaultLogo = "assets/image/favicon.png"
const COLLECTION_NAME = "liga_nacional"

let localDB = { teams: [], matches: [], phases: [], channels: [], conferences: [] }
let calMonth = new Date().getMonth()
let calYear = new Date().getFullYear()

function toArray(val) {
    if (Array.isArray(val)) return val
    if (val && typeof val === 'object') return Object.values(val)
    return []
}

function normalizeDB(rawData) {

    const data = rawData || {}
    const teams = toArray(data.teams)
    const matches = toArray(data.matches)
    const channels = toArray(data.channels)
    const rootConferences = toArray(data.conferences).map(c => typeof c === 'string' ? c.trim() : (c && c.name ? c.name.trim() : '')).filter(Boolean)
    const rootRules = toArray(data.qualificationRules || data.rules)

    let phases = toArray(data.phases).map(p => {

        if (typeof p === 'string') {

            return {
                name: p.trim(),
                conferences: [...rootConferences],
                zoneTeams: {},
                zoneStadiums: {},
                qualificationRules: [...rootRules]
            }

        }
        const phaseConfs = toArray(p.conferences).map(c => typeof c === 'string' ? c.trim() : (c && c.name ? c.name.trim() : '')).filter(Boolean)
        const phaseRules = toArray(p.qualificationRules || p.rules)

        return {
            ...p,
            name: (p.name || "Fase Regular").trim(),
            conferences: phaseConfs.length > 0 ? phaseConfs : [...rootConferences],
            zoneTeams: p.zoneTeams && typeof p.zoneTeams === 'object' ? p.zoneTeams : {},
            zoneStadiums: p.zoneStadiums && typeof p.zoneStadiums === 'object' ? p.zoneStadiums : {},
            qualificationRules: phaseRules.length > 0 ? phaseRules : [...rootRules]
        }

    }).filter(p => p.name)

    if (phases.length === 0) {

        phases = [{
            name: "Fase Regular",
            conferences: [...rootConferences],
            zoneTeams: {},
            zoneStadiums: {},
            qualificationRules: [...rootRules]
        }]

    }

    return {
        ...data,
        teams,
        matches,
        channels,
        conferences: rootConferences,
        phases
    }

}

function applySnapshotData(docSnap) {

    if (docSnap.exists()) {
        const prevPhase = document.getElementById('phaseSelect') ? document.getElementById('phaseSelect').value : ""
        const prevConf = document.getElementById('conferenceSelect') ? document.getElementById('conferenceSelect').value : ""
        localDB = normalizeDB(docSnap.data())
        populatePhases(prevPhase, prevConf)
    } 
    
    else {
        document.getElementById('matches-container').innerHTML = '<p style="text-align:center; color:#888; padding:30px;">No hay datos cargados aún.</p>'
        document.getElementById('standings-body').innerHTML = '<tr><td colspan="10" style="text-align:center; color:#888; padding:30px;">No hay equipos registrados.</td></tr>'
    }

}

async function initApp() {

    try {

        const docRef = doc(dbFire, COLLECTION_NAME, "data_v1")
        const docSnap = await getDoc(docRef)
        applySnapshotData(docSnap)

        onSnapshot(docRef, (liveSnap) => {
            applySnapshotData(liveSnap)
        }, (err) => {
            console.warn("Sincronización en vivo no disponible:", err)
        })
    } 
    
    catch (error) {
        console.error("Error conectando a la base de datos:", error)
    }

}

initApp()

function getPhaseConferences(phaseName) {

    const phaseObj = (localDB.phases || []).find(p => p.name === phaseName)
    const set = new Set()

    if (phaseObj && Array.isArray(phaseObj.conferences)) {
        phaseObj.conferences.forEach(c => { if (c && c.trim()) set.add(c.trim()); })
    }

    if (set.size === 0 && Array.isArray(localDB.conferences)) {
        localDB.conferences.forEach(c => { if (c && c.trim()) set.add(c.trim()); })
    }

    if (set.size === 0) {

        (localDB.teams || []).forEach(t => {

            toArray(t.phaseConferences).forEach(pc => {

                if ((!pc.phase || pc.phase === phaseName) && (pc.conference || pc.zone)) {
                    set.add(String(pc.conference || pc.zone).trim())
                }

            })

            if (phaseName === "Fase Regular" && t.conference && t.conference.trim()) {
                set.add(t.conference.trim())
            }

        })

    }

    if (set.size === 0) {

        (localDB.matches || []).forEach(m => {

            if ((!m.phase || m.phase === phaseName) && m.conference && m.conference.trim()) {
                set.add(m.conference.trim())
            }

        })

    }

    return Array.from(set)

}

function getTeamsForPhaseAndZone(phaseName, confName) {
    
    if (!phaseName || !confName) return []
    const phaseObj = (localDB.phases || []).find(p => p.name === phaseName)
    const phaseConfs = getPhaseConferences(phaseName)
    const isSingleZonePhase = phaseConfs.length <= 1

    const rawZoneList = phaseObj && phaseObj.zoneTeams && phaseObj.zoneTeams[confName]
        ? toArray(phaseObj.zoneTeams[confName])
        : null

    const zoneTeamNames = rawZoneList
        ? rawZoneList.map(item => (typeof item === 'string' ? item : (item && item.name ? item.name : '')).trim()).filter(Boolean)
        : null

    const matched = (localDB.teams || []).filter(t => {

        const cleanName = (t.name || "").trim()
        const pcList = toArray(t.phaseConferences)
        const hasInAssignments = pcList.some(pc => (pc.phase === phaseName) && ((pc.conference || pc.zone) === confName))
        const hasInZoneMap = zoneTeamNames ? zoneTeamNames.includes(cleanName) : false
        const hasLegacy = phaseName === "Fase Regular" && pcList.length === 0 && (t.conference || "").trim() === confName
        const hasUnassignedSingle = isSingleZonePhase && pcList.length === 0 && (!t.conference || t.conference.trim() === "")
        return hasInAssignments || hasInZoneMap || hasLegacy || hasUnassignedSingle

    })

    if (matched.length === 0 && isSingleZonePhase) {
        return [...(localDB.teams || [])]
    }

    return matched

}

function getTeamsForPhaseAllZones(phaseName) {

    const confs = getPhaseConferences(phaseName)
    const seen = new Set()
    const result = []

    confs.forEach(c => {

        getTeamsForPhaseAndZone(phaseName, c).forEach(t => {

            if (!seen.has(t.name)) {
                seen.add(t.name)
                result.push(t)
            }

        })

    })

    if (result.length === 0) {
        const byPhase = (localDB.teams || []).filter(t => (!t.phase || t.phase === phaseName))
        return byPhase.length > 0 ? byPhase : [...(localDB.teams || [])]
    }

    return result

}

function getNormalizedRules(phaseObj) {

    const rawRules = phaseObj && Array.isArray(phaseObj.qualificationRules) && phaseObj.qualificationRules.length > 0
        ? phaseObj.qualificationRules
        : toArray(localDB.qualificationRules || localDB.rules)

    return rawRules.map(r => ({
        ...r,
        type: r.type || 'range',
        from: Number(r.from ?? r.min ?? r.start ?? 0),
        to: Number(r.to ?? r.max ?? r.end ?? 0),
        count: Number(r.count ?? 0),
        label: r.label || r.name || r.text || '',
        color: r.color || '#28a745'
    }))

}

function getQualificationForPos(phaseObj, pos) {

    const rules = getNormalizedRules(phaseObj)

    for (const rule of rules) {

        if (rule.type === 'best_seconds') continue

        if (pos >= rule.from && pos <= rule.to) {

            return {
                label: rule.label,
                color: rule.color
            }

        }

    }

    return null

}

function getBestSecondsRule(phaseObj) {
    const rules = getNormalizedRules(phaseObj)
    return rules.find(r => r.type === 'best_seconds') || null
}

function compareCrossZoneTeams(a, b) {

    if (a.pj > 0 && b.pj === 0) return -1
    if (b.pj > 0 && a.pj === 0) return 1

    if (a.pj > 0 && b.pj > 0) {

        const ptsRatioDiff = (b.pts * a.pj) - (a.pts * b.pj)
        if (ptsRatioDiff !== 0) return ptsRatioDiff

        const difRatioDiff = ((b.pf - b.pc) * a.pj) - ((a.pf - a.pc) * b.pj)
        if (difRatioDiff !== 0) return difRatioDiff

        const pfRatioDiff = (b.pf * a.pj) - (a.pf * b.pj)
        if (pfRatioDiff !== 0) return pfRatioDiff

    }

    if (b.pts !== a.pts) return b.pts - a.pts
    const diffA = a.pf - a.pc
    const diffB = b.pf - b.pc
    if (diffB !== diffA) return diffB - diffA
    if (b.pf !== a.pf) return b.pf - a.pf
    return a.name.localeCompare(b.name)

}

function getBestSecondsMapForPhase(phaseName) {

    const phaseObj = (localDB.phases || []).find(p => p.name === phaseName)
    const bestSecRule = getBestSecondsRule(phaseObj)

    if (!phaseObj || !bestSecRule || Number(bestSecRule.count) < 1) {
        return { rule: null, ranked: [], qualifiedByConf: {} }
    }

    const confs = getPhaseConferences(phaseName)
    const secondsPool = []

    confs.forEach(c => {

        const zTeams = getTeamsForPhaseAndZone(phaseName, c)
        const zNames = new Set(zTeams.map(t => (t.name || "").trim()))

        const zMatches = (localDB.matches || []).filter(m =>
            (m.phase || "Fase Regular") === phaseName &&
            (m.conference === c || (!m.conference && zNames.has((m.home || "").trim()) && zNames.has((m.away || "").trim())))
        )

        const zStandings = calculateStandings(zTeams, zMatches)

        if (zStandings.length >= 2) {

            secondsPool.push({
                ...zStandings[1],
                conference: c
            })

        }

    })

    secondsPool.sort(compareCrossZoneTeams)
    const quota = Number(bestSecRule.count)
    const qualifiedByConf = {}

    secondsPool.slice(0, quota).forEach((item, idx) => {

        qualifiedByConf[item.conference] = {
            team: item.name,
            rank: idx + 1,
            label: bestSecRule.label,
            color: bestSecRule.color || '#0284c7'
        }

    })

    return { rule: bestSecRule, ranked: secondsPool, qualifiedByConf }

}

function renderStandingsLegend(phaseObj, showLegend = true) {

    const legendEl = document.getElementById('standings-legend')
    if (!legendEl) return

    if (!showLegend) {
        legendEl.classList.add('hidden')
        legendEl.innerHTML = ''
        return
    }

    legendEl.classList.remove('hidden')

    const rules = getNormalizedRules(phaseObj)

    if (rules.length === 0) {

        legendEl.innerHTML = `
            <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
                <div style="width: 14px; height: 14px; background: #28a745; border-radius: 4px; flex-shrink: 0;"></div>
                <span>1° al 4° Puesto (Clasifican directamente a Cuartos de Final)</span>
            </div>
            <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
                <div style="width: 14px; height: 14px; background: #8fd19e; border-radius: 4px; flex-shrink: 0;"></div>
                <span>5° al 12° Puesto (Clasifican a Reclasificación / Play-In)</span>
            </div>
            <div style="display: flex; align-items: center; gap: 10px;">
                <div style="width: 14px; height: 14px; background: #dc3545; border-radius: 4px; flex-shrink: 0;"></div>
                <span>17° y 18° Puesto (Juegan Playout de Descenso)</span>
            </div>
        `

        return

    }

    legendEl.innerHTML = rules.map((r, idx) => {

        const mb = idx < rules.length - 1 ? 'margin-bottom: 10px;' : ''

        const prefix = r.type === 'best_seconds'
            ? (Number(r.count) === 1 ? '1 Mejor Segundo' : `${r.count} Mejores Segundos`)
            : (Number(r.from) === Number(r.to) ? `${r.from}° Puesto` : `${r.from}° al ${r.to}° Puesto`)

        return `
            <div style="display: flex; align-items: center; gap: 10px; ${mb}">
                <div style="width: 14px; height: 14px; background: ${r.color || '#28a745'}; border-radius: 4px; flex-shrink: 0;"></div>
                <span>${prefix} (${r.label})</span>
            </div>
        `

    }).join('')

}

function renderBestSecondsPublicTable(bestSecData) {

    const box = document.getElementById('best-seconds-public-box')
    if (!box) return

    if (!bestSecData || !bestSecData.rule || bestSecData.ranked.length === 0) {
        box.classList.add('hidden')
        box.innerHTML = ''
        return
    }

    const { rule, ranked } = bestSecData
    const quota = Number(rule.count) || 0

    const rowsHtml = ranked.map((sec, idx) => {

        const rank = idx + 1
        const isQual = rank <= quota
        const dg = sec.pf - sec.pc
        const dgText = dg > 0 ? `+${dg}` : `${dg}`
        const badgeBg = isQual ? (rule.color || '#0284c7') : '#f1f5f9'
        const badgeColor = isQual ? '#fff' : 'var(--black)'
        const rowHighlight = isQual ? `background: ${(rule.color || '#0284c7')}14;` : ''

        return `
            <tr style="${rowHighlight}">
                <td><div class="cell-pos-box" style="background:${badgeBg}; color:${badgeColor}; border-color:${badgeBg}; margin:0 auto;">${rank}</div></td>
                <td style="text-align:left;">
                    <div style="display:flex; align-items:center; gap:6px;">
                        <img src="${sec.logo || defaultLogo}" class="t-logo" style="width:20px; height:20px; margin:0;">
                        <span>${sec.code || sec.name}</span>
                    </div>
                </td>
                <td style="font-size:0.75rem; color:var(--cool-gray);">${sec.conference}</td>
                <td>${sec.pj}</td>
                <td style="font-weight:900;">${sec.pts}</td>
                <td>${dgText}</td>
            </tr>
        `

    }).join('')

    box.classList.remove('hidden')

    box.innerHTML = `
        <div class="best-sec-public-card">
            <div class="best-sec-public-header" style="color:${rule.color || '#0284c7'};">
                <span>🏅 Tabla de Segundos Puestos</span>
                <span style="font-size:0.75rem;">Clasifican ${quota}</span>
            </div>
            <div class="table-responsive">
                <table class="best-sec-public-table">
                    <thead>
                        <tr>
                            <th style="width:38px;">#</th>
                            <th style="text-align:left;">Equipo</th>
                            <th>Conferencia</th>
                            <th>PJ</th>
                            <th>PTS</th>
                            <th>DIF</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
        </div>
    `

}

function populatePhases(preferredPhase = "", preferredConf = "") {

    const phaseSelect = document.getElementById('phaseSelect')
    if(!phaseSelect) return
    let options = ''
    const phases = localDB.phases && localDB.phases.length > 0 ? localDB.phases : [{ name: "Fase Regular" }]
    phases.forEach(p => { options += `<option value="${p.name}">${p.name}</option>`; })
    phaseSelect.innerHTML = options

    if (preferredPhase && phases.some(p => p.name === preferredPhase)) {
        phaseSelect.value = preferredPhase
    }

    window.updatePublicConferenceSelect(preferredConf)

}

window.toggleMainView = (view) => {

    const btnZone = document.getElementById('btn-view-zone')
    const btnDaily = document.getElementById('btn-view-daily')
    const btnCalendar = document.getElementById('btn-view-calendar')
    
    const dailyFilters = document.getElementById('daily-filters')
    const zoneFilters = document.getElementById('zone-filters')
    
    const zoneContent = document.getElementById('view-zone-content')
    const dailyContent = document.getElementById('view-daily-content')
    const calendarContent = document.getElementById('view-calendar-content')

    btnZone.classList.remove('active')
    btnDaily.classList.remove('active')
    btnCalendar.classList.remove('active')
    dailyFilters.classList.add('hidden')
    zoneFilters.classList.add('hidden')
    zoneContent.classList.add('hidden')
    dailyContent.classList.add('hidden')
    calendarContent.classList.add('hidden')

    if (view === 'zone') {
        btnZone.classList.add('active')
        zoneFilters.classList.remove('hidden')
        zoneContent.classList.remove('hidden')
    } 
    
    else if (view === 'daily') {

        btnDaily.classList.add('active')
        dailyFilters.classList.remove('hidden')
        dailyContent.classList.remove('hidden')

        if(!document.getElementById('dailyDateSelect').value) window.setToday()
        else window.loadDailyMatches()

    } 
    
    else if (view === 'calendar') {
        btnCalendar.classList.add('active');
        zoneFilters.classList.remove('hidden')
        calendarContent.classList.remove('hidden')
        window.renderCalendar()
    }

}

window.setToday = () => {
    const today = new Date()
    const yyyy = today.getFullYear()
    const mm = String(today.getMonth() + 1).padStart(2, '0')
    const dd = String(today.getDate()).padStart(2, '0')
    document.getElementById('dailyDateSelect').value = `${yyyy}-${mm}-${dd}`
    window.loadDailyMatches()
}

window.updatePublicConferenceSelect = (preferredConf = "") => {

    const phaseName = document.getElementById('phaseSelect').value
    const confSelect = document.getElementById('conferenceSelect')
    const teamFilter = document.getElementById('teamFilterSelect')
    if(!confSelect) return

    const uniqueConfs = getPhaseConferences(phaseName)

    if (uniqueConfs.length === 0) {
        confSelect.innerHTML = '<option value="general">General</option>'
        confSelect.value = 'general'
        confSelect.disabled = true
    } 
    
    else if (uniqueConfs.length === 1) {
        const onlyConf = uniqueConfs[0]
        confSelect.innerHTML = `<option value="${onlyConf}">${onlyConf}</option><option value="all">Todas las Conferencias</option>`
        confSelect.value = (preferredConf === "all") ? "all" : onlyConf
        confSelect.disabled = false
    } 
    
    else {

        const sortedConfs = [...uniqueConfs].sort()
        let options = '<option value="all">Todas las Conferencias</option>'
        
        sortedConfs.forEach(c => {
            if(c) options += `<option value="${c}">${c}</option>`
        })

        confSelect.innerHTML = options

        if (preferredConf && (preferredConf === "all" || sortedConfs.includes(preferredConf))) {
            confSelect.value = preferredConf
        } 
        
        else {
            confSelect.value = sortedConfs[0]
        }

        confSelect.disabled = false

    }

    if(teamFilter) {
        teamFilter.innerHTML = '<option value="">Todos los equipos</option>'
        teamFilter.disabled = false
    }

    window.loadData()

}

window.loadData = () => {

    const phase = document.getElementById('phaseSelect') ? document.getElementById('phaseSelect').value : "Fase Regular"
    const confCode = document.getElementById('conferenceSelect') ? document.getElementById('conferenceSelect').value : "general"
    const teamFilter = document.getElementById('teamFilterSelect')
    const selectedTeam = teamFilter ? teamFilter.value : ""
    const stadiumBanner = document.getElementById('zone-stadium-banner')
    const bestSecBox = document.getElementById('best-seconds-public-box')
    const phaseObj = (localDB.phases || []).find(p => p.name === phase)
    const phaseConfs = getPhaseConferences(phase)

    let filteredMatches = (localDB.matches || []).filter(m => (!m.phase || m.phase === phase))

    if (confCode === "general" || !confCode) {

        renderStandingsLegend(phaseObj, true)

        if (stadiumBanner) { 
            stadiumBanner.classList.add('hidden')
            stadiumBanner.innerText = ''
        }

        if (bestSecBox) { 
            bestSecBox.classList.add('hidden')
            bestSecBox.innerHTML = ''
        }

        const baseTeams = getTeamsForPhaseAllZones(phase)

        if (teamFilter) {

            teamFilter.innerHTML = '<option value="">Todos los equipos</option>'

            [...baseTeams].sort((a,b) => a.name.localeCompare(b.name)).forEach(t => {
                const opt = document.createElement('option')
                opt.value = t.name
                opt.textContent = t.name
                teamFilter.appendChild(opt)
            })

            if (baseTeams.some(t => t.name === selectedTeam)) { 
                teamFilter.value = selectedTeam
            }

            teamFilter.disabled = false

        }

        let teamFilteredMatches = filteredMatches
        const currentTeam = teamFilter ? teamFilter.value : ""
        
        if (currentTeam) {
            teamFilteredMatches = filteredMatches.filter(m => m.home === currentTeam || m.away === currentTeam)
        }

        renderMatches(teamFilteredMatches, localDB.teams)
        renderStandings(baseTeams, filteredMatches, phaseObj, null, false)

    } 
    
    else if (confCode === "all") {
        renderStandingsLegend(phaseObj, true)

        if (stadiumBanner) { 
            stadiumBanner.classList.add('hidden')
            stadiumBanner.innerText = ''
        }

        if (bestSecBox) { 
            bestSecBox.classList.add('hidden')
            bestSecBox.innerHTML = ''
        }

        if (teamFilter) {
            teamFilter.innerHTML = '<option value="">Todos los equipos</option>'
            teamFilter.disabled = true
        }

        const allPhaseTeams = getTeamsForPhaseAllZones(phase)
        document.getElementById('matches-container').innerHTML = '<p style="text-align:center; color:#888; padding:30px;">Para ver los partidos, selecciona una conferencia específica.</p>'
        renderStandings(allPhaseTeams, filteredMatches, phaseObj, null, false)

    } 
    
    else {

        renderStandingsLegend(phaseObj, true)

        const zoneStadium = phaseObj && phaseObj.zoneStadiums && phaseObj.zoneStadiums[confCode]
            ? phaseObj.zoneStadiums[confCode].trim()
            : ""

        if (stadiumBanner) {

            if (zoneStadium) {
                stadiumBanner.innerText = `🏟️ Sede: ${zoneStadium}`
                stadiumBanner.classList.remove('hidden')
            } 
            
            else {
                stadiumBanner.classList.add('hidden')
                stadiumBanner.innerText = ''
            }

        }

        const baseTeams = getTeamsForPhaseAndZone(phase, confCode)
        const zoneNamesSet = new Set(baseTeams.map(t => (t.name || "").trim()))
        const isSingleZonePhase = phaseConfs.length <= 1

        filteredMatches = filteredMatches.filter(m =>
            m.conference === confCode ||
            (isSingleZonePhase && (!m.conference || m.conference.trim() === "")) ||
            (!m.conference && zoneNamesSet.has((m.home || "").trim()) && zoneNamesSet.has((m.away || "").trim()))
        )

        if (teamFilter) {

            teamFilter.innerHTML = '<option value="">Todos los equipos</option>'

            [...baseTeams].sort((a,b) => a.name.localeCompare(b.name)).forEach(t => {
                const opt = document.createElement('option'); opt.value = t.name; opt.textContent = t.name; teamFilter.appendChild(opt)
            })

            if (baseTeams.some(t => t.name === selectedTeam)) { 
                teamFilter.value = selectedTeam
            }

            teamFilter.disabled = false

        }
        
        let teamFilteredMatches = filteredMatches
        const currentTeam = teamFilter ? teamFilter.value : ""

        if (currentTeam) { 
            teamFilteredMatches = filteredMatches.filter(m => m.home === currentTeam || m.away === currentTeam)
        }

        const bestSecData = getBestSecondsMapForPhase(phase)
        const qualifiedSecondForZone = bestSecData.qualifiedByConf ? bestSecData.qualifiedByConf[confCode] : null
        renderBestSecondsPublicTable(bestSecData)

        renderMatches(teamFilteredMatches, localDB.teams)
        renderStandings(baseTeams, filteredMatches, phaseObj, qualifiedSecondForZone, false)
    }

    window.renderCalendar()

}

window.filterMatchesByTeam = () => { 
    window.loadData()
}

function getTeamRecord(teamName, phase) {

    let wins = 0
    let losses = 0
    const cleanTarget = (teamName || "").trim()

    (localDB.matches || []).forEach(m => {

        const matchPhase = m.phase || "Fase Regular"

        if (m.homePts !== '-' && m.awayPts !== '-' && matchPhase === phase) {

            const h = parseInt(m.homePts)
            const a = parseInt(m.awayPts)

            if ((m.home || "").trim() === cleanTarget) { 
                if (h > a) wins++
                else if (h < a) losses++
            } 

            else if ((m.away || "").trim() === cleanTarget) { 
                if (a > h) wins++
                else if (a < h) losses++
            }

        }

    })

    return `${wins}-${losses}`

}

window.loadDailyMatches = () => {

    const dateVal = document.getElementById('dailyDateSelect').value
    const container = document.getElementById('daily-matches-container')
    if(!dateVal) return

    const matches = (localDB.matches || []).filter(m => m.date === dateVal)

    if(matches.length === 0) {
        container.innerHTML = '<div class="stat-card"><p style="text-align:center; color:#888; font-weight:600; padding:30px;">No hay partidos programados para esta fecha.</p></div>'
        return
    }

    const grouped = {}

    matches.forEach(m => { 
        const phaseName = m.phase || "Fase Regular"
        const groupKey = m.conference ? `${phaseName} - ${m.conference}` : phaseName
        if(!grouped[groupKey]) grouped[groupKey] = []
        grouped[groupKey].push(m)
    })

    let html = ''

    Object.keys(grouped).sort().forEach(group => {

        html += `
        <details class="daily-accordion" open>
            <summary>📍 ${group}</summary>
            <div class="daily-accordion-content">`
        
        grouped[group].sort((a, b) => {

            const timeA = a.time || "00:00"
            const timeB = b.time || "00:00"
            return timeB.localeCompare(timeA)
    
        }).forEach(m => {

            const phaseMatched = m.phase || "Fase Regular"
            const homeTeam = (localDB.teams || []).find(t => (t.name || "").trim() === (m.home || "").trim()) || { logo: defaultLogo }
            const awayTeam = (localDB.teams || []).find(t => (t.name || "").trim() === (m.away || "").trim()) || { logo: defaultLogo }
            
            const hLogo = homeTeam.logo || defaultLogo
            const aLogo = awayTeam.logo || defaultLogo
            const hCode = homeTeam.code || (m.home || "").substring(0,3).toUpperCase()
            const aCode = awayTeam.code || (m.away || "").substring(0,3).toUpperCase()
            
            const hRecord = getTeamRecord(m.home, phaseMatched)
            const aRecord = getTeamRecord(m.away, phaseMatched)
            const channelObj = (localDB.channels || []).find(c => c.name === m.channel)
            const channelHtml = channelObj ? `<img src="${channelObj.logo}" title="${channelObj.name}" style="height: 28px; object-fit: contain; margin-left: 10px; background: white; border-radius: 4px; padding: 2px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">` : ''

            const hPts = parseInt(m.homePts)
            const aPts = parseInt(m.awayPts)
            const hWin = !isNaN(hPts) && !isNaN(aPts) && hPts > aPts ? 'winner' : ''
            const aWin = !isNaN(hPts) && !isNaN(aPts) && aPts > hPts ? 'winner' : ''
            const stadiumName = m.stadium && m.stadium.trim() !== '' ? m.stadium : 'Estadio a definir'
            const timeStr = m.time ? m.time : '--:--'
            const statusStr = (m.homePts !== '-' && m.awayPts !== '-') ? 'Finalizado' : 'Pendiente'

            html += `
            <div class="daily-match-card">
                <div class="dmc-info"><span class="dmc-time" style="display:flex; align-items:center;">${timeStr} ${channelHtml}</span><span class="dmc-status">${statusStr}</span></div>
                <div class="dmc-teams">
                    <div class="dmc-team-row"><div class="dmc-team-left"><img src="${hLogo}" class="dmc-logo"><div class="dmc-name-box"><span class="dmc-name">${hCode}</span><span class="dmc-record">(${hRecord})</span></div></div><span class="dmc-score ${hWin}">${m.homePts !== '-' ? m.homePts : '-'}</span></div>
                    <div class="dmc-team-row"><div class="dmc-team-left"><img src="${aLogo}" class="dmc-logo"><div class="dmc-name-box"><span class="dmc-name">${aCode}</span><span class="dmc-record">(${aRecord})</span></div></div><span class="dmc-score ${aWin}">${m.awayPts !== '-' ? m.awayPts : '-'}</span></div>
                    <div style="font-size:0.75rem; color:var(--cool-gray); margin-top:6px; display:flex; align-items:center; gap:5px;"><i class="ri-map-pin-line"></i> ${stadiumName}</div>
                </div>
            </div>`
        })

        html += `</div></details>`

    })

    container.innerHTML = html

}

function renderMatches(matches, allTeams) {

    const container = document.getElementById('matches-container')
    container.innerHTML = ''

    if (!matches || matches.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:#888; padding:30px;">No hay partidos cargados para esta selección.</p>'
        return
    }

    const groupedByRound = {}

    matches.forEach(m => {

        const roundKey = (m.round && String(m.round).trim() !== '') ? String(m.round).trim() : 'Fase Regular'
        const dateKey = m.date || 'Sin fecha'

        if (!groupedByRound[roundKey]) groupedByRound[roundKey] = {}
        if (!groupedByRound[roundKey][dateKey]) groupedByRound[roundKey][dateKey] = []
        groupedByRound[roundKey][dateKey].push(m)

    })
    
    const rounds = Object.keys(groupedByRound).sort((a, b) => {

        const numA = a.match(/\d+/) ? parseInt(a.match(/\d+/)[0]) : 0
        const numB = b.match(/\d+/) ? parseInt(b.match(/\d+/)[0]) : 0

        if (numA !== numB) return numA - numB
        return a.localeCompare(b)

    })
    
    let isFirst = true

    rounds.forEach(round => {

        const activeClass = isFirst ? 'active' : ''
        const showClass = isFirst ? 'show' : ''
        isFirst = false;
        let matchesHtml = ''
        let totalMatchesInRound = 0
        const dates = Object.keys(groupedByRound[round]).sort((a, b) => new Date(b) - new Date(a))

        dates.forEach(dateStr => {

            const dayMatches = groupedByRound[round][dateStr]
            const dateInfo = dateStr !== 'Sin fecha' ? formatDateInfo(dateStr) : { dayName: '', dateShort: 'Sin fecha' }
            const dayString = `${dateInfo.dayName} ${dateInfo.dateShort}`.trim()
            const count = dayMatches.length; totalMatchesInRound += count

            matchesHtml += `
            <details class="day-accordion" open>
                <summary><i class="ri-calendar-event-fill" style="margin-right:8px;"></i> ${dayString} <span style="font-size:0.75rem; color:#888; margin-left:auto;">(${count} partido${count > 1 ? 's' : ''})</span></summary>
                <div class="day-accordion-content">`

            dayMatches.sort((a, b) => (b.time || "00:00").localeCompare(a.time || "00:00")).forEach(m => {

                const phaseMatched = m.phase || "Fase Regular"
                const homeTeam = (allTeams || []).find(t => (t.name || "").trim() === (m.home || "").trim()) || { logo: defaultLogo }
                const awayTeam = (allTeams || []).find(t => (t.name || "").trim() === (m.away || "").trim()) || { logo: defaultLogo }
                
                const hLogo = homeTeam.logo || defaultLogo; const aLogo = awayTeam.logo || defaultLogo
                const hCode = homeTeam.code || (m.home || "").substring(0,3).toUpperCase()
                const aCode = awayTeam.code || (m.away || "").substring(0,3).toUpperCase()
                const hRecord = getTeamRecord(m.home, phaseMatched); const aRecord = getTeamRecord(m.away, phaseMatched)

                const channelObj = (localDB.channels || []).find(c => c.name === m.channel)
                const channelHtml = channelObj ? `<img src="${channelObj.logo}" title="${channelObj.name}" style="height: 28px; object-fit: contain; margin-left: 10px; background: white; border-radius: 4px; padding: 2px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">` : ''

                const hPts = parseInt(m.homePts)
                const aPts = parseInt(m.awayPts)
                const hWin = !isNaN(hPts) && !isNaN(aPts) && hPts > aPts ? 'winner' : ''
                const aWin = !isNaN(hPts) && !isNaN(aPts) && aPts > hPts ? 'winner' : ''
                const stadiumName = m.stadium && m.stadium.trim() !== '' ? m.stadium : 'Estadio a definir'
                const timeStr = m.time ? m.time : '--:--'
                const statusStr = (m.homePts !== '-' && m.awayPts !== '-') ? 'Finalizado' : 'Pendiente'

                matchesHtml += `
                <div class="daily-match-card">
                    <div class="dmc-info"><span class="dmc-time" style="display:flex; align-items:center;">${timeStr} ${channelHtml}</span><span class="dmc-status">${statusStr}</span></div>
                    <div class="dmc-teams">
                        <div class="dmc-team-row"><div class="dmc-team-left"><img src="${hLogo}" class="dmc-logo"><div class="dmc-name-box"><span class="dmc-name">${hCode}</span><span class="dmc-record">(${hRecord})</span></div></div><span class="dmc-score ${hWin}">${m.homePts !== '-' ? m.homePts : '-'}</span></div>
                        <div class="dmc-team-row"><div class="dmc-team-left"><img src="${aLogo}" class="dmc-logo"><div class="dmc-name-box"><span class="dmc-name">${aCode}</span><span class="dmc-record">(${aRecord})</span></div></div><span class="dmc-score ${aWin}">${m.awayPts !== '-' ? m.awayPts : '-'}</span></div>
                        <div style="font-size:0.75rem; color:var(--cool-gray); margin-top:6px; display:flex; align-items:center; gap:5px;"><i class="ri-map-pin-line"></i> ${stadiumName}</div>
                    </div>
                </div>`

            })

            matchesHtml += `</div></details>`

        })

        container.innerHTML += `<div class="round-wrapper"><div class="round-header ${activeClass}" onclick="toggleRound(this)"><span>${round} <span style="font-size:0.8rem; color:var(--cool-gray); margin-left:8px; font-weight:700;">(${totalMatchesInRound} partido${totalMatchesInRound > 1 ? 's' : ''})</span></span><i class='bx bx-chevron-down arrow-icon'></i></div><div class="round-content ${showClass}">${matchesHtml}</div></div>`
    
    })

}

window.changeMonth = (dir) => {
    calMonth += dir

    if (calMonth > 11) { 
        calMonth = 0
        calYear++
    } 
    
    else if (calMonth < 0) { 
        calMonth = 11
        calYear--
    }

    window.renderCalendar()

}

window.renderCalendar = () => {

    const monthNames = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
    const dayNamesMobile = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB']
    const monthLabel = document.getElementById('calendar-month-year')
    if (monthLabel) monthLabel.innerText = `${monthNames[calMonth]} ${calYear}`
    
    const grid = document.getElementById('calendar-grid')
    if (!grid) return

    grid.innerHTML = `
        <div class="calendar-day-header">Lun</div><div class="calendar-day-header">Mar</div><div class="calendar-day-header">Mie</div>
        <div class="calendar-day-header">Jue</div><div class="calendar-day-header">Vie</div><div class="calendar-day-header">Sab</div>
        <div class="calendar-day-header">Dom</div>
    `

    let firstDay = new Date(calYear, calMonth, 1).getDay() - 1
    if (firstDay < 0) firstDay = 6
    
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate()

    for (let i = 0; i < firstDay; i++) { 
        grid.innerHTML += `<div class="calendar-day empty"></div>`
    }

    const phase = document.getElementById('phaseSelect') ? document.getElementById('phaseSelect').value : "Fase Regular"
    const confCode = document.getElementById('conferenceSelect') ? document.getElementById('conferenceSelect').value : ""
    const currentTeam = document.getElementById('teamFilterSelect') ? document.getElementById('teamFilterSelect').value : ""
    const phaseConfs = getPhaseConferences(phase)
    const isSingleZonePhase = phaseConfs.length <= 1
    
    const matchesByDate = {}
    
    (localDB.matches || []).forEach(m => {

        const matchPhase = m.phase || "Fase Regular"

        if(m.date && matchPhase === phase) {

            if (confCode && confCode !== "all" && confCode !== "general") {
                const matchesConf = m.conference === confCode || (isSingleZonePhase && (!m.conference || m.conference.trim() === ""))
                if (!matchesConf) return
            }

            if (currentTeam && confCode !== "all" && m.home !== currentTeam && m.away !== currentTeam) return

            const [y, mo, d] = m.date.split('-')

            if(parseInt(y) === calYear && parseInt(mo) - 1 === calMonth) {
                const dayNum = parseInt(d)
                if(!matchesByDate[dayNum]) matchesByDate[dayNum] = []
                matchesByDate[dayNum].push(m)
            }

        }

    })

    for (let i = 1; i <= daysInMonth; i++) {

        const currentDate = new Date(calYear, calMonth, i)
        const currentDayStr = dayNamesMobile[currentDate.getDay()]

        let dayHtml = `<div class="calendar-day"><div class="calendar-date"><span class="mobile-day-name">${currentDayStr}</span>${i}</div><div class="calendar-events-container">`

        if (matchesByDate[i]) {

            matchesByDate[i].sort((a,b) => (a.time || "00:00").localeCompare(b.time || "00:00")).forEach(m => {

                const tHome = (localDB.teams || []).find(t => (t.name || "").trim() === (m.home || "").trim()) || { code: (m.home || "").substring(0,3).toUpperCase(), logo: defaultLogo }
                const tAway = (localDB.teams || []).find(t => (t.name || "").trim() === (m.away || "").trim()) || { code: (m.away || "").substring(0,3).toUpperCase(), logo: defaultLogo }
                const channelObj = (localDB.channels || []).find(c => c.name === m.channel)
                const channelHtml = channelObj ? `<img src="${channelObj.logo}" title="${channelObj.name}" class="cal-channel-logo">` : ''

                let matchResultHtml = ''
                let hWeight = '500'
                let aWeight = '500'
                let hColor = 'var(--text-main)'
                let aColor = 'var(--text-main)'
                
                if (m.homePts !== '-' && m.awayPts !== '-') {
                    const hPts = parseInt(m.homePts)
                    const aPts = parseInt(m.awayPts)
                    hWeight = hPts > aPts ? '900' : '500'; aWeight = aPts > hPts ? '900' : '500'
                    hColor = hPts > aPts ? 'var(--accent-color)' : 'var(--text-main)'
                    aColor = aPts > hPts ? 'var(--accent-color)' : 'var(--text-main)'
                    matchResultHtml = `<div class="cal-ev-res-box"><span class="cal-ev-res-pts" style="font-weight:${hWeight}; color:${hColor};">${hPts}</span><span class="cal-ev-res-sep">-</span><span class="cal-ev-res-pts" style="font-weight:${aWeight}; color:${aColor};">${aPts}</span></div>`
                } 
                
                else {
                    matchResultHtml = `<span class="cal-ev-vs">vs</span>`
                }

                dayHtml += `
                <div class="calendar-event" title="${m.home} vs ${m.away}">
                    <div class="cal-ev-top">
                        <span class="cal-ev-time"><i class="ri-time-line"></i> ${m.time || '--:--'} Hs</span>
                        ${channelHtml}
                    </div>
                    <div class="cal-ev-match">
                        <div class="cal-ev-team home">
                            <span class="cal-ev-code" style="font-weight:${hWeight}; color:${hColor};">${tHome.code}</span>
                            <img src="${tHome.logo || defaultLogo}" class="cal-team-logo">
                        </div>
                        ${matchResultHtml}
                        <div class="cal-ev-team away">
                            <img src="${tAway.logo || defaultLogo}" class="cal-team-logo">
                            <span class="cal-ev-code" style="font-weight:${aWeight}; color:${aColor};">${tAway.code}</span>
                        </div>
                    </div>
                </div>`

            })

        }

        dayHtml += `</div></div>`; grid.innerHTML += dayHtml

    }

}

function calculateStandings(teams, matches) {

    let standings = (teams || []).map(t => ({
        name: (t.name || "").trim(),
        code: t.code,
        logo: t.logo || defaultLogo,
        pj: 0, pg: 0, pp: 0, pf: 0, pc: 0, pts: 0, pct: 0, form: [] 
    }))

    const validMatches = (matches || []).filter(m => m.homePts !== "-" && m.awayPts !== "-")
    const sortedMatches = [...validMatches].sort((a, b) => new Date(a.date) - new Date(b.date))

    sortedMatches.forEach(m => {

        const hPts = parseInt(m.homePts), aPts = parseInt(m.awayPts)

        if (!isNaN(hPts) && !isNaN(aPts)) {

            const hIdx = standings.findIndex(s => s.name === (m.home || "").trim())
            const aIdx = standings.findIndex(s => s.name === (m.away || "").trim())

            if (hIdx !== -1 && aIdx !== -1) {

                standings[hIdx].pj++
                standings[aIdx].pj++
                standings[hIdx].pf += hPts
                standings[hIdx].pc += aPts
                standings[aIdx].pf += aPts
                standings[aIdx].pc += hPts

                if (hPts > aPts) { 

                    standings[hIdx].pg++
                    standings[hIdx].pts += 2
                    standings[hIdx].form.push('G')

                    standings[aIdx].pp++
                    standings[aIdx].pts += 1
                    standings[aIdx].form.push('P')

                } 
                
                else if (aPts > hPts) { 
                    standings[aIdx].pg++
                    standings[aIdx].pts += 2
                    standings[aIdx].form.push('G')

                    standings[hIdx].pp++
                    standings[hIdx].pts += 1
                    standings[hIdx].form.push('P')

                } 
                
                else { 
                    standings[hIdx].pts += 1
                    standings[aIdx].pts += 1
                }

            }

        }

    })

    standings.forEach(t => { t.pct = t.pj > 0 ? (t.pg / t.pj) : 0; })

    standings.sort((a, b) => {

        if (Math.abs(b.pct - a.pct) > 0.0001) return b.pct - a.pct
        if (b.pts !== a.pts) return b.pts - a.pts

        let h2hPtsA = 0, h2hPtsB = 0, h2hDifA = 0, h2hDifB = 0

        validMatches.forEach(m => {

            const hPts = parseInt(m.homePts), aPts = parseInt(m.awayPts)
            if (isNaN(hPts) || isNaN(aPts)) return
            const cleanHome = (m.home || "").trim()
            const cleanAway = (m.away || "").trim()

            if (cleanHome === a.name && cleanAway === b.name) {

                h2hDifA += (hPts - aPts)
                h2hDifB += (aPts - hPts)

                if (hPts > aPts) { 
                    h2hPtsA += 2
                    h2hPtsB += 1
                }

                else if (aPts > hPts) { 
                    h2hPtsB += 2
                    h2hPtsA += 1
                }

            } 
            
            else if (cleanHome === b.name && cleanAway === a.name) {

                h2hDifB += (hPts - aPts)
                h2hDifA += (aPts - hPts)

                if (hPts > aPts) { 
                    h2hPtsB += 2
                    h2hPtsA += 1
                }

                else if (aPts > hPts) { 
                    h2hPtsA += 2
                    h2hPtsB += 1
                }

            }

        })

        if (h2hPtsB !== h2hPtsA) return h2hPtsB - h2hPtsA
        if (h2hDifB !== h2hDifA) return h2hDifB - h2hDifA

        const diffA = a.pf - a.pc
        const diffB = b.pf - b.pc

        if (diffA !== diffB) return diffB - diffA
        if (b.pf !== a.pf) return b.pf - a.pf
        return a.name.localeCompare(b.name)

    })

    return standings

}

function renderStandings(teams, matches, phaseObj = null, qualifiedSecondForZone = null, isGeneralTable = false) {

    const tbody = document.getElementById('standings-body')
    tbody.innerHTML = ''

    if (!teams || teams.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; color:#888; padding:30px;">No hay equipos registrados.</td></tr>'
        return
    }

    const standings = calculateStandings(teams, matches)
    const rules = getNormalizedRules(phaseObj)
    const hasCustomRules = rules.length > 0
    const showQualificationColors = !isGeneralTable

    standings.forEach((t, i) => {

        const pos = i + 1
        const dg = t.pf - t.pc
        let dgClass = 'dg-neu'
        let dgText = dg

        if(dg > 0) { 
            dgClass = 'dg-pos'
            dgText = '+' + dg
        }

        if(dg < 0) { 
            dgClass = 'dg-neg'
        }
        
        const codeName = t.code ? t.code : t.name.substring(0,3).toUpperCase()
        let pctDisplay = "0.00"
        
        if (t.pj > 0) { 
            pctDisplay = (t.pg / t.pj).toFixed(2)
        }

        let posColorBg = '#f1f5f9'
        let posColorText = 'var(--black)'
        let posBorder = '#cbd5e1'
        let posTitle = ''

        if (showQualificationColors) {

            if (hasCustomRules) {

                const qual = getQualificationForPos(phaseObj, pos)

                if (qual) {
                    posColorBg = qual.color
                    posColorText = '#fff'
                    posBorder = qual.color
                    posTitle = qual.label
                }

                if (pos === 2 && qualifiedSecondForZone && qualifiedSecondForZone.team === t.name) {
                    posColorBg = qualifiedSecondForZone.color
                    posColorText = '#fff'
                    posBorder = qualifiedSecondForZone.color
                    posTitle = qualifiedSecondForZone.label
                }

            } 
            
            else {

                if (i < 4) { 
                    posColorBg = '#28a745'
                    posColorText = '#fff'
                    posBorder = '#28a745'
                } 

                else if (i >= 4 && i < 12) { 
                    posColorBg = '#8fd19e'
                    posColorText = '#fff'
                    posBorder = '#8fd19e'
                }

                else if (i === 16 || i === 17) { 
                    posColorBg = '#dc3545'
                    posColorText = '#fff'
                    posBorder = '#dc3545'
                }

            }

        }

        const last5 = t.form.slice(-5)
        let rachaHtml = '<div class="racha-box">'

        if (last5.length === 0) { rachaHtml += '<span style="color:#888; font-size:0.8rem;">-</span>' } 

        else { 

            last5.forEach(res => { 
                const badgeClass = res === 'G' ? 'r-win' : 'r-loss'
                rachaHtml += `<span class="r-badge ${badgeClass}">${res}</span>`
            })

        }

        rachaHtml += '</div>'

        const teamLink = `equipo.html?liga=liga_nacional&equipo=${encodeURIComponent(t.name)}`

        const row = `
            <tr>
                <td><div class="cell-pos-box" title="${posTitle}" style="background:${posColorBg}; color:${posColorText}; border-color:${posBorder};">${pos}</div></td>
                <td style="text-align:center;">
                    <a href="${teamLink}" target="_blank" class="team-link" style="display:inline-block; text-decoration:none; color:inherit;">
                        <img src="${t.logo || defaultLogo}" class="t-logo" title="${t.name}" style="margin: 0 auto; display: block;">
                        <span class="t-name-full">${t.name}</span>
                        <span class="t-name-code">${codeName}</span>
                    </a>
                </td>
                <td class="col-pj">${t.pj}</td><td class="col-pg">${t.pg}</td><td class="col-pp">${t.pp}</td><td class="col-pct">${pctDisplay}</td>
                <td class="col-pf">${t.pf}</td><td class="col-pc">${t.pc}</td><td class="col-dg ${dgClass}">${dgText}</td><td class="col-racha">${rachaHtml}</td>
            </tr>`

        tbody.innerHTML += row

    })

}

function formatDateInfo(dateString) {

    if(!dateString) return { dayName: '-', dateShort: '-' }
    const dateObj = new Date(dateString + 'T00:00:00')
    const days = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB']
    const dayNum = String(dateObj.getDate()).padStart(2, '0')
    const monthNum = String(dateObj.getMonth() + 1).padStart(2, '0')
    return { dayName: days[dateObj.getDay()], dateShort: `${dayNum}/${monthNum}` }
}

window.toggleRound = (header) => { 
    header.classList.toggle('active')
    header.nextElementSibling.classList.toggle('show') 
}
