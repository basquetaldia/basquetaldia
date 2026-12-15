import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js"
import { getFirestore, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js"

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

let localDB = { teams: [], matches: [], phases: [], channels: [], conferences: [] }
let calMonth = new Date().getMonth()
let calYear = new Date().getFullYear()

function escHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
}

function initApp() {

    const docRef = doc(dbFire, "liga_femenina", "data_v1")

    onSnapshot(docRef, (docSnap) => {

        if (docSnap.exists()) {
            localDB = docSnap.data()
        } 

        else {
            localDB = { teams: [], matches: [], phases: [{ name: "Fase Regular", conferences: [] }], channels: [], conferences: [] }
        }

        if (!Array.isArray(localDB.teams)) localDB.teams = []

        if (!Array.isArray(localDB.matches)) localDB.matches = []

        if (!Array.isArray(localDB.channels)) localDB.channels = []

        if (!Array.isArray(localDB.conferences)) localDB.conferences = []

        if (!Array.isArray(localDB.phases) || localDB.phases.length === 0) {
            localDB.phases = [{ name: "Fase Regular", conferences: localDB.conferences || [] }]
        }

        populatePhases()

    }, (error) => {
        console.error("Error conectando a la base de datos:", error)
    })

}

initApp()

function populatePhases() {

    const phaseSelect = document.getElementById('phaseSelect')
    if (!phaseSelect) return

    const prevPhase = phaseSelect.value
    const phases = localDB.phases

    let options = ''

    phases.forEach(p => {
        options += `<option value="${escHtml(p.name)}">${escHtml(p.name)}</option>`
    })

    phaseSelect.innerHTML = options

    if (prevPhase && phases.some(p => p.name === prevPhase)) {
        phaseSelect.value = prevPhase
    } 
    
    else if (phases.length > 0) {
        phaseSelect.value = phases[phases.length - 1].name
    }

    window.updatePublicConferenceSelect()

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

        if (!document.getElementById('dailyDateSelect').value) window.setToday()

        else window.loadDailyMatches()

    } 
    
    else if (view === 'calendar') {
        btnCalendar.classList.add('active')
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

window.updatePublicConferenceSelect = () => {

    const phaseName = document.getElementById('phaseSelect').value
    const confSelect = document.getElementById('conferenceSelect')
    const teamFilter = document.getElementById('teamFilterSelect')
    if (!confSelect) return

    const prevConf = confSelect.value
    const phaseObj = localDB.phases.find(p => p.name === phaseName)
    let uniqueConfs = phaseObj && Array.isArray(phaseObj.conferences) ? [...phaseObj.conferences] : []

    localDB.matches.forEach(m => {

        if ((m.phase || "Fase Regular") === phaseName && m.conference && !uniqueConfs.includes(m.conference)) {
            uniqueConfs.push(m.conference)
        }

    })

    let options = '<option value="all">Todas las Conferencias</option>'

    uniqueConfs.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).forEach(c => {
        if (c) options += `<option value="${escHtml(c)}">${escHtml(c)}</option>`
    })

    confSelect.innerHTML = options
    confSelect.disabled = false

    if (prevConf && (prevConf === "all" || uniqueConfs.includes(prevConf))) {
        confSelect.value = prevConf
    } 
    
    else {
        confSelect.value = "all"
    }

    if (teamFilter) {
        teamFilter.innerHTML = '<option value="">Todos los equipos</option>'
        teamFilter.disabled = false
    }

    window.loadData()

}

function getTeamsForPhaseAndConference(phaseName, confName) {

    const phaseObj = localDB.phases.find(p => p.name === phaseName)
    const zoneTeamNames = (phaseObj && phaseObj.zoneTeams && Array.isArray(phaseObj.zoneTeams[confName]))
        ? phaseObj.zoneTeams[confName]
        : null

    return localDB.teams.filter(t => {

        const inPhaseConfs = Array.isArray(t.phaseConferences) &&
            t.phaseConferences.some(pc => pc.phase === phaseName && pc.conference === confName)

        const inZoneTeams = zoneTeamNames ? zoneTeamNames.includes(t.name) : false

        const isLegacy = (!Array.isArray(t.phaseConferences) || t.phaseConferences.length === 0) &&
            (!t.phase || t.phase === phaseName) &&
            t.conference === confName

        return inPhaseConfs || inZoneTeams || isLegacy

    })

}

function getAllTeamsInPhase(phaseName) {

    const phaseObj = localDB.phases.find(p => p.name === phaseName)
    const confs = phaseObj && Array.isArray(phaseObj.conferences) ? phaseObj.conferences : []
    const seen = new Set()
    const result = []

    confs.forEach(c => {

        getTeamsForPhaseAndConference(phaseName, c).forEach(t => {

            if (!seen.has(t.name)) {
                seen.add(t.name)
                result.push(t)
            }

        })

    })


    if (result.length === 0) {

        localDB.teams.forEach(t => {

            if (t.phase === phaseName && !seen.has(t.name)) {
                seen.add(t.name)
                result.push(t)
            }

        })

    }

    return result

}

window.loadData = () => {

    const phase = document.getElementById('phaseSelect') ? document.getElementById('phaseSelect').value : "Fase Regular"
    const confCode = document.getElementById('conferenceSelect') ? document.getElementById('conferenceSelect').value : "all"
    const teamFilter = document.getElementById('teamFilterSelect')
    const selectedTeam = teamFilter ? teamFilter.value : ""

    const phaseObj = localDB.phases.find(p => p.name === phase) || { name: phase, conferences: [] }
    let filteredMatches = localDB.matches.filter(m => (m.phase || "Fase Regular") === phase)

    const standingsTitleEl = document.getElementById('standings-section-title')

    if (standingsTitleEl) {
        standingsTitleEl.innerText = `Posiciones — ${phase}`
    }

    if (confCode === "all" || !confCode) {

        const phaseTeams = getAllTeamsInPhase(phase)

        if (teamFilter) {

            teamFilter.innerHTML = '<option value="">Todos los equipos</option>'

            phaseTeams.sort((a, b) => a.name.localeCompare(b.name)).forEach(t => {

                const opt = document.createElement('option')
                opt.value = t.name
                opt.textContent = t.name
                teamFilter.appendChild(opt)

            })

            if (phaseTeams.some(t => t.name === selectedTeam)) teamFilter.value = selectedTeam

            teamFilter.disabled = false

        }

        let teamFilteredMatches = filteredMatches

        const currentTeam = teamFilter ? teamFilter.value : ""

        if (currentTeam) {
            teamFilteredMatches = filteredMatches.filter(m => m.home === currentTeam || m.away === currentTeam)
        }

        renderMatches(teamFilteredMatches, localDB.teams, true)

        renderPhaseStandings(phaseObj, null)

    } 
    
    else {

        const zoneTeams = getTeamsForPhaseAndConference(phase, confCode)
        filteredMatches = filteredMatches.filter(m => m.conference === confCode)

        if (teamFilter) {

            teamFilter.innerHTML = '<option value="">Todos los equipos</option>'

            zoneTeams.sort((a, b) => a.name.localeCompare(b.name)).forEach(t => {
                const opt = document.createElement('option')
                opt.value = t.name
                opt.textContent = t.name
                teamFilter.appendChild(opt)
            })

            if (zoneTeams.some(t => t.name === selectedTeam)) teamFilter.value = selectedTeam
            teamFilter.disabled = false

        }

        let teamFilteredMatches = filteredMatches
        const currentTeam = teamFilter ? teamFilter.value : ""

        if (currentTeam) {
            teamFilteredMatches = filteredMatches.filter(m => m.home === currentTeam || m.away === currentTeam)
        }

        renderMatches(teamFilteredMatches, localDB.teams, false)
        renderPhaseStandings(phaseObj, confCode)

    }

    window.renderCalendar()

}

window.filterMatchesByTeam = () => { window.loadData() }

function getTeamRecord(teamName, phase) {

    let wins = 0
    let losses = 0

    localDB.matches.forEach(m => {

        const matchPhase = m.phase || "Fase Regular"

        if (m.homePts !== '-' && m.awayPts !== '-' && matchPhase === phase) {
            const h = parseInt(m.homePts, 10)
            const a = parseInt(m.awayPts, 10)

            if (m.home === teamName) { 
                if (h > a) wins++ 
                else if (h < a) losses++
            } 

            else if (m.away === teamName) { 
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

    if (!dateVal) return

    const matches = localDB.matches.filter(m => m.date === dateVal)
    if (matches.length === 0) {
        container.innerHTML = '<div class="stat-card"><p style="text-align:center; color:#888; font-weight:600; padding:30px;">No hay partidos programados para esta fecha.</p></div>'
        return
    }

    const grouped = {}

    matches.forEach(m => { 
        const phaseName = m.phase || "Fase Regular"
        const groupKey = `${phaseName} - ${m.conference || 'Torneo'}`
        if (!grouped[groupKey]) grouped[groupKey] = []
        grouped[groupKey].push(m)
    })

    let html = ''

    Object.keys(grouped).sort().forEach(group => {

        html += `
        <details class="daily-accordion" open>
            <summary>📍 ${escHtml(group)}</summary>
            <div class="daily-accordion-content">`
        
        grouped[group].sort((a, b) => {

            const timeA = a.time || "00:00"
            const timeB = b.time || "00:00"
            return timeB.localeCompare(timeA)

        }).forEach(m => {

            const phaseMatched = m.phase || "Fase Regular"
            const homeTeam = localDB.teams.find(t => t.name === m.home) || { logo: defaultLogo }
            const awayTeam = localDB.teams.find(t => t.name === m.away) || { logo: defaultLogo }
            
            const hLogo = homeTeam.logo
            const aLogo = awayTeam.logo
            const hCode = homeTeam.code || m.home.substring(0, 3).toUpperCase()
            const aCode = awayTeam.code || m.away.substring(0, 3).toUpperCase()
            
            const hRecord = getTeamRecord(m.home, phaseMatched); const aRecord = getTeamRecord(m.away, phaseMatched)
            const channelObj = localDB.channels.find(c => c.name === m.channel)
            const channelHtml = channelObj ? `<img src="${channelObj.logo}" title="${escHtml(channelObj.name)}" style="height: 28px; object-fit: contain; margin-left: 10px; background: white; border-radius: 4px; padding: 2px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">` : ''

            const hPts = parseInt(m.homePts, 10); const aPts = parseInt(m.awayPts, 10)
            const hWin = !isNaN(hPts) && !isNaN(aPts) && hPts > aPts ? 'winner' : ''
            const aWin = !isNaN(hPts) && !isNaN(aPts) && aPts > hPts ? 'winner' : ''
            const stadiumName = m.stadium && m.stadium.trim() !== '' ? m.stadium : 'Estadio a definir'
            const timeStr = m.time ? m.time : '--:--'
            const statusStr = (m.homePts !== '-' && m.awayPts !== '-') ? 'Finalizado' : 'Pendiente'

            html += `
            <div class="daily-match-card">
                <div class="dmc-info"><span class="dmc-time" style="display:flex; align-items:center;">${timeStr} ${channelHtml}</span><span class="dmc-status">${statusStr}</span></div>
                <div class="dmc-teams">
                    <div class="dmc-team-row"><div class="dmc-team-left"><img src="${hLogo}" class="dmc-logo"><div class="dmc-name-box"><span class="dmc-name">${escHtml(hCode)}</span><span class="dmc-record">(${hRecord})</span></div></div><span class="dmc-score ${hWin}">${m.homePts !== '-' ? m.homePts : '-'}</span></div>
                    <div class="dmc-team-row"><div class="dmc-team-left"><img src="${aLogo}" class="dmc-logo"><div class="dmc-name-box"><span class="dmc-name">${escHtml(aCode)}</span><span class="dmc-record">(${aRecord})</span></div></div><span class="dmc-score ${aWin}">${m.awayPts !== '-' ? m.awayPts : '-'}</span></div>
                    <div style="font-size:0.75rem; color:var(--cool-gray); margin-top:6px; display:flex; align-items:center; gap:5px;"><i class="ri-map-pin-line"></i> ${escHtml(stadiumName)}</div>
                </div>
            </div>`
        })

        html += `</div></details>`

    })

    container.innerHTML = html

}

function renderMatches(matches, allTeams, showConfBadge = false) {

    const container = document.getElementById('matches-container')
    container.innerHTML = ''

    if (matches.length === 0) { 

        container.innerHTML = '<p style="text-align:center; color:#888; padding:30px;">No hay partidos cargados para esta selección.</p>'
        return
    }

    const groupedByRound = {}

    matches.forEach(m => {
        const rKey = m.round || "Jornada"
        if (!groupedByRound[rKey]) groupedByRound[rKey] = {}
        if (!groupedByRound[rKey][m.date]) groupedByRound[rKey][m.date] = []
        groupedByRound[rKey][m.date].push(m)
    })
    
    const rounds = Object.keys(groupedByRound).sort((a, b) => {
        const numA = a.match(/\d+/) ? parseInt(a.match(/\d+/)[0], 10) : 0
        const numB = b.match(/\d+/) ? parseInt(b.match(/\d+/)[0], 10) : 0
        if (numA !== numB) return numA - numB
        return a.localeCompare(b)
    })
    
    let isFirst = true

    rounds.forEach(round => {

        const activeClass = isFirst ? 'active' : ''
        const showClass = isFirst ? 'show' : ''
        isFirst = false
        let matchesHtml = ''; let totalMatchesInRound = 0
        const dates = Object.keys(groupedByRound[round]).sort((a, b) => new Date(b) - new Date(a))

        dates.forEach(dateStr => {

            const dayMatches = groupedByRound[round][dateStr]
            const dateInfo = formatDateInfo(dateStr)
            const dayString = `${dateInfo.dayName} ${dateInfo.dateShort}`
            const count = dayMatches.length; totalMatchesInRound += count

            matchesHtml += `
            <details class="day-accordion" open>
                <summary><i class="ri-calendar-event-fill" style="margin-right:8px;"></i> ${dayString} <span style="font-size:0.75rem; color:#888; margin-left:auto;">(${count} partido${count > 1 ? 's' : ''})</span></summary>
                <div class="day-accordion-content">`

            dayMatches.sort((a, b) => (b.time || "00:00").localeCompare(a.time || "00:00")).forEach(m => {

                const phaseMatched = m.phase || "Fase Regular"
                const homeTeam = allTeams.find(t => t.name === m.home) || { logo: defaultLogo }
                const awayTeam = allTeams.find(t => t.name === m.away) || { logo: defaultLogo }
                
                const hLogo = homeTeam.logo; const aLogo = awayTeam.logo
                const hCode = homeTeam.code || m.home.substring(0, 3).toUpperCase()
                const aCode = awayTeam.code || m.away.substring(0, 3).toUpperCase()
                const hRecord = getTeamRecord(m.home, phaseMatched); const aRecord = getTeamRecord(m.away, phaseMatched)

                const channelObj = localDB.channels.find(c => c.name === m.channel)
                const channelHtml = channelObj ? `<img src="${channelObj.logo}" title="${escHtml(channelObj.name)}" style="height: 28px; object-fit: contain; margin-left: 10px; background: white; border-radius: 4px; padding: 2px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">` : ''

                const hPts = parseInt(m.homePts, 10); const aPts = parseInt(m.awayPts, 10)
                const hWin = !isNaN(hPts) && !isNaN(aPts) && hPts > aPts ? 'winner' : ''
                const aWin = !isNaN(hPts) && !isNaN(aPts) && aPts > hPts ? 'winner' : ''
                const stadiumName = m.stadium && m.stadium.trim() !== '' ? m.stadium : 'Estadio a definir'
                const timeStr = m.time ? m.time : '--:--'
                const statusStr = (m.homePts !== '-' && m.awayPts !== '-') ? 'Finalizado' : 'Pendiente'
                const confBadge = (showConfBadge && m.conference) ? `<span class="match-conf-pill">${escHtml(m.conference)}</span>` : ''

                matchesHtml += `
                <div class="daily-match-card">
                    <div class="dmc-info"><span class="dmc-time" style="display:flex; align-items:center;">${timeStr} ${channelHtml} ${confBadge}</span><span class="dmc-status">${statusStr}</span></div>
                    <div class="dmc-teams">
                        <div class="dmc-team-row"><div class="dmc-team-left"><img src="${hLogo}" class="dmc-logo"><div class="dmc-name-box"><span class="dmc-name">${escHtml(hCode)}</span><span class="dmc-record">(${hRecord})</span></div></div><span class="dmc-score ${hWin}">${m.homePts !== '-' ? m.homePts : '-'}</span></div>
                        <div class="dmc-team-row"><div class="dmc-team-left"><img src="${aLogo}" class="dmc-logo"><div class="dmc-name-box"><span class="dmc-name">${escHtml(aCode)}</span><span class="dmc-record">(${aRecord})</span></div></div><span class="dmc-score ${aWin}">${m.awayPts !== '-' ? m.awayPts : '-'}</span></div>
                        <div style="font-size:0.75rem; color:var(--cool-gray); margin-top:6px; display:flex; align-items:center; gap:5px;"><i class="ri-map-pin-line"></i> ${escHtml(stadiumName)}</div>
                    </div>
                </div>`

            })

            matchesHtml += `</div></details>`

        })

        
        container.innerHTML += `<div class="round-wrapper"><div class="round-header ${activeClass}" onclick="toggleRound(this)"><span>${escHtml(round)} <span style="font-size:0.8rem; color:var(--cool-gray); margin-left:8px; font-weight:700;">(${totalMatchesInRound} partido${totalMatchesInRound > 1 ? 's' : ''})</span></span><i class='bx bx-chevron-down arrow-icon'></i></div><div class="round-content ${showClass}">${matchesHtml}</div></div>`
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
    document.getElementById('calendar-month-year').innerText = `${monthNames[calMonth]} ${calYear}`
    
    const grid = document.getElementById('calendar-grid')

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
    
    const matchesByDate = {}
    
    localDB.matches.forEach(m => {

        const matchPhase = m.phase || "Fase Regular"

        if (m.date && matchPhase === phase) {

            if (confCode && confCode !== "all" && m.conference !== confCode) return
            if (currentTeam && m.home !== currentTeam && m.away !== currentTeam) return

            const [y, mo, d] = m.date.split('-')

            if (parseInt(y, 10) === calYear && parseInt(mo, 10) - 1 === calMonth) {
                const dayNum = parseInt(d, 10)
                if (!matchesByDate[dayNum]) matchesByDate[dayNum] = []
                matchesByDate[dayNum].push(m)
            }

        }

    })

    for (let i = 1; i <= daysInMonth; i++) {

        const currentDate = new Date(calYear, calMonth, i)
        const currentDayStr = dayNamesMobile[currentDate.getDay()]
        
        let dayHtml = `<div class="calendar-day"><div class="calendar-date"><span class="mobile-day-name">${currentDayStr}</span>${i}</div><div class="calendar-events-container">`

        if (matchesByDate[i]) {

            matchesByDate[i].sort((a, b) => (a.time || "00:00").localeCompare(b.time || "00:00")).forEach(m => {

                const tHome = localDB.teams.find(t => t.name === m.home) || { code: m.home.substring(0, 3).toUpperCase(), logo: defaultLogo }
                const tAway = localDB.teams.find(t => t.name === m.away) || { code: m.away.substring(0, 3).toUpperCase(), logo: defaultLogo }
                const channelObj = localDB.channels.find(c => c.name === m.channel)
                const channelHtml = channelObj ? `<img src="${channelObj.logo}" title="${escHtml(channelObj.name)}" class="cal-channel-logo">` : ''

                let matchResultHtml = ''
                let hWeight = '500'
                let aWeight = '500'
                let hColor = 'var(--text-main)'; let aColor = 'var(--text-main)'
                
                if (m.homePts !== '-' && m.awayPts !== '-') {
                    const hPts = parseInt(m.homePts, 10); const aPts = parseInt(m.awayPts, 10)
                    hWeight = hPts > aPts ? '900' : '500'; aWeight = aPts > hPts ? '900' : '500'
                    hColor = hPts > aPts ? 'var(--accent-color)' : 'var(--text-main)'
                    aColor = aPts > hPts ? 'var(--accent-color)' : 'var(--text-main)'
                    matchResultHtml = `<div class="cal-ev-res-box"><span class="cal-ev-res-pts" style="font-weight:${hWeight}; color:${hColor};">${hPts}</span><span class="cal-ev-res-sep">-</span><span class="cal-ev-res-pts" style="font-weight:${aWeight}; color:${aColor};">${aPts}</span></div>`
                } 
                
                else {
                    matchResultHtml = `<span class="cal-ev-vs">vs</span>`
                }

                dayHtml += `
                <div class="calendar-event" title="${escHtml(m.home)} vs ${escHtml(m.away)}">
                    <div class="cal-ev-top">
                        <span class="cal-ev-time"><i class="ri-time-line"></i> ${m.time} Hs</span>
                        ${channelHtml}
                    </div>
                    <div class="cal-ev-match">
                        <div class="cal-ev-team home">
                            <span class="cal-ev-code" style="font-weight:${hWeight}; color:${hColor};">${escHtml(tHome.code)}</span>
                            <img src="${tHome.logo}" class="cal-team-logo">
                        </div>
                        ${matchResultHtml}
                        <div class="cal-ev-team away">
                            <img src="${tAway.logo}" class="cal-team-logo">
                            <span class="cal-ev-code" style="font-weight:${aWeight}; color:${aColor};">${escHtml(tAway.code)}</span>
                        </div>
                    </div>
                </div>`
            })
        }

        dayHtml += `</div></div>`; grid.innerHTML += dayHtml

    }

}

function getPhaseQualificationRules(phaseObj) {

    if (phaseObj && Array.isArray(phaseObj.qualificationRules)) {
        return phaseObj.qualificationRules
    }
    
    return [{ from: 1, to: 4, label: "Clasifican a Cuadrangulares Semifinales", color: "#28a745" }]

}

function getQualificationForPosition(rules, pos) {

    for (const r of rules) {

        if (r.type === "best_seconds") continue

        if (pos >= Number(r.from) && pos <= Number(r.to)) {
            return {
                label: r.label,
                color: r.color || "#28a745"
            }
        }

    }

    return null

}

function calculateStandings(teams, matches) {

    let standings = teams.map(t => ({
        name: t.name, code: t.code, logo: t.logo || defaultLogo,
        pj: 0, pg: 0, pp: 0, pf: 0, pc: 0, pts: 0, pct: 0, form: [] 
    }))

    const teamSet = new Set(teams.map(t => t.name))

    const validMatches = matches
        .filter(m => m.homePts !== "-" && m.awayPts !== "-" && teamSet.has(m.home) && teamSet.has(m.away))
        .sort((a, b) => new Date(a.date) - new Date(b.date))

    validMatches.forEach(m => {

        const hPts = parseInt(m.homePts, 10), aPts = parseInt(m.awayPts, 10)

        if (!isNaN(hPts) && !isNaN(aPts)) {

            const hIdx = standings.findIndex(s => s.name === m.home)
            const aIdx = standings.findIndex(s => s.name === m.away)

            if (hIdx !== -1 && aIdx !== -1) {

                standings[hIdx].pj++; standings[aIdx].pj++
                standings[hIdx].pf += hPts; standings[hIdx].pc += aPts
                standings[aIdx].pf += aPts; standings[aIdx].pc += hPts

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

    standings.forEach(t => { t.pct = t.pj > 0 ? (t.pg / t.pj) : 0 })

    standings.sort((a, b) => {

        if (Math.abs(b.pct - a.pct) > 1e-9) return b.pct - a.pct
        if (b.pts !== a.pts) return b.pts - a.pts


        let h2hPtsA = 0, h2hPtsB = 0, h2hDifA = 0, h2hDifB = 0

        validMatches.forEach(m => {

            const hPts = parseInt(m.homePts, 10), aPts = parseInt(m.awayPts, 10)

            if (isNaN(hPts) || isNaN(aPts)) return

            if (m.home === a.name && m.away === b.name) {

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
            
            else if (m.home === b.name && m.away === a.name) {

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

        const diffA = a.pf - a.pc; const diffB = b.pf - b.pc
        if (diffA !== diffB) return diffB - diffA
        if (b.pf !== a.pf) return b.pf - a.pf
        return a.name.localeCompare(b.name)

    })

    return standings

}

function compareBestSeconds(a, b) {

    if (a.pj > 0 && b.pj === 0) return -1
    if (b.pj > 0 && a.pj === 0) return 1
    if (Math.abs(b.pct - a.pct) > 1e-9) return b.pct - a.pct

    if (a.pj > 0 && b.pj > 0) {

        const diffA = a.pf - a.pc
        const diffB = b.pf - b.pc
        const difRatioDiff = (diffB * a.pj) - (diffA * b.pj)

        if (difRatioDiff !== 0) return difRatioDiff

        const pfRatioDiff = (b.pf * a.pj) - (a.pf * b.pj)

        if (pfRatioDiff !== 0) return pfRatioDiff

    }

    return a.name.localeCompare(b.name)

}

function renderPhaseStandings(phaseObj, selectedConf) {

    const container = document.getElementById('standings-tables-container')

    if (!container) return

    const phaseName = phaseObj.name || "Fase Regular"
    const allConfs = Array.isArray(phaseObj.conferences) ? phaseObj.conferences : []
    const targetConfs = selectedConf ? [selectedConf] : allConfs

    if (targetConfs.length === 0) {
        container.innerHTML = `<p style="text-align:center; color:#888; padding:30px;">Aún no hay conferencias o zonas configuradas en <strong>${escHtml(phaseName)}</strong>.</p>`
        return
    }

    const rules = getPhaseQualificationRules(phaseObj)
    const bestSecRule = rules.find(r => r.type === "best_seconds")

    const standingsByConf = {}

    allConfs.forEach(c => {
        const zTeams = getTeamsForPhaseAndConference(phaseName, c)
        const zMatches = localDB.matches.filter(m => (m.phase || "Fase Regular") === phaseName && m.conference === c)
        standingsByConf[c] = calculateStandings(zTeams, zMatches)
    })

    const qualifiedSecondTeams = new Set()
    let rankedSecondsList = []

    if (bestSecRule && Number(bestSecRule.count) > 0) {

        allConfs.forEach(c => {

            const rows = standingsByConf[c] || []

            if (rows.length >= 2) {
                rankedSecondsList.push({ ...rows[1], conference: c })
            }

        })

        rankedSecondsList.sort(compareBestSeconds)

        rankedSecondsList.slice(0, Number(bestSecRule.count)).forEach(item => {
            qualifiedSecondTeams.add(`${item.conference}::${item.name}`)
        })

    }

    const legendHtml = rules.length > 0 ? `
        <div class="standings-legend" style="margin-top: 16px; padding: 14px; background: var(--card-bg); border-radius: 12px; border: 1px dashed var(--border-color); font-size: 0.85rem; font-weight: 700; color: var(--cool-gray); display: flex; flex-direction: column; gap: 8px;">
            ${rules.map(r => {
                const prefix = r.type === "best_seconds"
                    ? (Number(r.count) === 1 ? "Mejor 2° Puesto" : `${r.count} Mejores 2° Puestos`)
                    : (Number(r.from) === Number(r.to) ? `${r.from}° Puesto` : `${r.from}° al ${r.to}° Puesto`)

                const color = r.color || "#28a745"

                return `
                <div style="display: flex; align-items: center; gap: 10px;">
                    <div style="width: 14px; height: 14px; background: ${color}; border-radius: 4px; flex-shrink: 0;"></div>
                    <span>${escHtml(prefix)} (${escHtml(r.label)})</span>
                </div>`
            }).join("")}

        </div>` : ""

    let html = ""

    targetConfs.forEach(confName => {

        const standings = standingsByConf[confName] || []
        const zoneStadium = phaseObj.zoneStadiums && phaseObj.zoneStadiums[confName]
            ? phaseObj.zoneStadiums[confName].trim()
            : ""

        const stadiumHtml = zoneStadium
            ? `<span class="zone-stadium-tag">🏟️ Sede: ${escHtml(zoneStadium)}</span>`
            : ""

        let rowsHtml = ""

        if (standings.length === 0) {
            rowsHtml = `<tr><td colspan="10" style="text-align:center; color:#888; padding:26px;">No hay equipos asignados a esta zona.</td></tr>`
        } 
        
        else {

            standings.forEach((t, i) => {
                const pos = i + 1
                const dg = t.pf - t.pc
                let dgClass = 'dg-neu'; let dgText = dg

                if (dg > 0) { 
                    dgClass = 'dg-pos'
                    dgText = '+' + dg
                }

                if (dg < 0) { 
                    dgClass = 'dg-neg'
                }

                const codeName = t.code ? t.code : t.name.substring(0, 3).toUpperCase()
                const pctDisplay = t.pj > 0 ? (t.pg / t.pj).toFixed(2) : "0.00"

                let posColorBg = '#f1f5f9'
                let posColorText = 'var(--black)'
                let posBorder = '#cbd5e1'

                const directQual = getQualificationForPosition(rules, pos)

                if (directQual) {
                    posColorBg = directQual.color
                    posColorText = '#fff'
                    posBorder = directQual.color
                } 
                
                else if (pos === 2 && bestSecRule && qualifiedSecondTeams.has(`${confName}::${t.name}`)) {
                    posColorBg = bestSecRule.color || '#0284c7'
                    posColorText = '#fff'
                    posBorder = bestSecRule.color || '#0284c7'
                }

                const last5 = t.form.slice(-5)
                let rachaHtml = '<div class="racha-box">'

                if (last5.length === 0) {
                    rachaHtml += '<span style="color:#888; font-size:0.8rem;">-</span>'
                } 
                
                else {

                    last5.forEach(res => {
                        const badgeClass = res === 'G' ? 'r-win' : 'r-loss'
                        rachaHtml += `<span class="r-badge ${badgeClass}">${res}</span>`
                    })

                }

                rachaHtml += '</div>'

                const teamLink = `equipo.html?liga=liga_femenina&equipo=${encodeURIComponent(t.name)}`

                rowsHtml += `
                    <tr>
                        <td><div class="cell-pos-box" style="background:${posColorBg}; color:${posColorText}; border-color:${posBorder};">${pos}</div></td>
                        <td style="text-align:center;">
                            <a href="${teamLink}" target="_blank" class="team-link" style="display:inline-block; text-decoration:none; color:inherit;">
                                <img src="${t.logo}" class="t-logo" title="${escHtml(t.name)}" style="margin: 0 auto; display: block;">
                                <span class="t-name-full">${escHtml(t.name)}</span>
                                <span class="t-name-code">${escHtml(codeName)}</span>
                            </a>
                        </td>
                        <td class="col-pj">${t.pj}</td>
                        <td class="col-pg">${t.pg}</td>
                        <td class="col-pp">${t.pp}</td>
                        <td class="col-pct">${pctDisplay}</td>
                        <td class="col-pf">${t.pf}</td>
                        <td class="col-pc">${t.pc}</td>
                        <td class="col-dg ${dgClass}">${dgText}</td>
                        <td class="col-racha">${rachaHtml}</td>
                    </tr>`
            })
        }

        html += `
        <div class="zone-table-block">
            
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Pos</th>
                            <th style="text-align:center;">Equipo</th>
                            <th class="col-pj" title="Partidos Jugados">PJ</th>
                            <th class="col-pg" title="Ganados">PG</th>
                            <th class="col-pp" title="Perdidos">PP</th>
                            <th class="col-pct" title="Porcentaje">%</th>
                            <th class="col-pf" title="Puntos a Favor">GF</th>
                            <th class="col-pc" title="Puntos en Contra">GC</th>
                            <th class="col-dg" title="Diferencia de Puntos">DG</th>
                            <th class="col-racha" title="Últimos 5 partidos">Racha</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>
            </div>
            ${legendHtml}
        </div>`
    })


    if (!selectedConf && bestSecRule && allConfs.length > 1 && rankedSecondsList.length > 0) {

        const quota = Number(bestSecRule.count) || 0
        const bColor = bestSecRule.color || "#0284c7"

        const secRowsHtml = rankedSecondsList.map((t, idx) => {
            const rank = idx + 1
            const isQual = rank <= quota
            const posBg = isQual ? bColor : '#f1f5f9'
            const posTxt = isQual ? '#fff' : 'var(--black)'
            const posBrd = isQual ? bColor : '#cbd5e1'
            const dg = t.pf - t.pc
            const dgClass = dg > 0 ? 'dg-pos' : (dg < 0 ? 'dg-neg' : 'dg-neu')
            const dgText = dg > 0 ? `+${dg}` : dg
            const codeName = t.code ? t.code : t.name.substring(0, 3).toUpperCase()
            const pctDisplay = t.pj > 0 ? (t.pg / t.pj).toFixed(2) : "0.00"
            const teamLink = `equipo.html?liga=liga_femenina&equipo=${encodeURIComponent(t.name)}`

            return `
                <tr>
                    <td><div class="cell-pos-box" style="background:${posBg}; color:${posTxt}; border-color:${posBrd};">${rank}</div></td>
                    <td style="text-align:center;">
                        <a href="${teamLink}" target="_blank" class="team-link" style="display:inline-block; text-decoration:none; color:inherit;">
                            <img src="${t.logo}" class="t-logo" title="${escHtml(t.name)}" style="margin: 0 auto; display: block;">
                            <span class="t-name-full">${escHtml(t.name)} <small style="color:var(--cool-gray); font-weight:700;">(${escHtml(t.conference)})</small></span>
                            <span class="t-name-code">${escHtml(codeName)}</span>
                        </a>
                    </td>
                    <td class="col-pj">${t.pj}</td>
                    <td class="col-pg">${t.pg}</td>
                    <td class="col-pp">${t.pp}</td>
                    <td class="col-pct">${pctDisplay}</td>
                    <td class="col-pf">${t.pf}</td>
                    <td class="col-pc">${t.pc}</td>
                    <td class="col-dg ${dgClass}">${dgText}</td>
                </tr>`

        }).join("")

        html += `
        <div class="zone-table-block">
            <div class="zone-table-header" style="border-color:${bColor};">
                <span class="zone-table-title" style="color:${bColor};">🏅 Tabla de Segundos Puestos (Clasifican ${quota})</span>
            </div>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>#</th>
                            <th style="text-align:center;">Equipo (2° de Zona)</th>
                            <th class="col-pj">PJ</th>
                            <th class="col-pg">PG</th>
                            <th class="col-pp">PP</th>
                            <th class="col-pct">%</th>
                            <th class="col-pf">GF</th>
                            <th class="col-pc">GC</th>
                            <th class="col-dg">DG</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${secRowsHtml}
                    </tbody>
                </table>
            </div>
        </div>`

    }

    container.innerHTML = html

}

function formatDateInfo(dateString) {
    if (!dateString) return { dayName: '-', dateShort: '-' }
    const dateObj = new Date(dateString + 'T00:00:00')
    const days = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB']
    const dayNum = String(dateObj.getDate()).padStart(2, '0')
    const monthNum = String(dateObj.getMonth() + 1).padStart(2, '0')
    return { dayName: days[dateObj.getDay()], dateShort: `${dayNum}/${monthNum}` }
}

window.toggleRound = (header) => { header.classList.toggle('active'); header.nextElementSibling.classList.toggle('show') }
