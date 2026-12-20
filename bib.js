/*
  Reads ref.bib and fills the publication lists on the page.

  In index.html:
    <ul class="pubs" data-bib-mine="preprints"></ul>     every entry with ME as an author, from arXiv e-prints
    <ul class="pubs" data-bib-mine="published"></ul>     every entry with ME as an author, from a journal
    <ul class="pubs compact" data-bib-keys="key1, key2"></ul>   the named entries (yours first, then by date)

  Nothing here needs editing to add a paper: put the BibTeX in ref.bib.
*/
(function () {
	var ME = 'Grehan';              // surname shown in bold and used for the Publications tab
	var MAX_AUTHORS = 8;            // longer author lists are shortened to "..., et al."

	var JOURNALS = {
		'\\apj': 'The Astrophysical Journal', '\\apjl': 'The Astrophysical Journal Letters',
		'\\apjs': 'The Astrophysical Journal Supplement Series', '\\mnras': 'Monthly Notices of the Royal Astronomical Society',
		'\\aap': 'Astronomy & Astrophysics', '\\prd': 'Physical Review D', '\\prl': 'Physical Review Letters',
		'\\pre': 'Physical Review E', '\\jpp': 'Journal of Plasma Physics', '\\nat': 'Nature', '\\natas': 'Nature Astronomy',
		'\\jcap': 'Journal of Cosmology and Astroparticle Physics', '\\ssr': 'Space Science Reviews',
		'\\araa': 'Annual Review of Astronomy and Astrophysics', '\\physrep': 'Physics Reports'
	};
	var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

	// ---------- BibTeX parsing ----------
	function parse(text) {
		var out = {}, i = 0, n = text.length;
		while (true) {
			var at = text.indexOf('@', i);
			if (at < 0) break;
			var open = text.indexOf('{', at);
			if (open < 0) break;
			var type = text.slice(at + 1, open).trim().toLowerCase();
			if (type === 'comment' || type === 'string' || type === 'preamble' || !/^[a-z]+$/.test(type)) { i = open + 1; continue; }
			var comma = text.indexOf(',', open);
			var key = text.slice(open + 1, comma).trim();
			var e = { key: key, type: type };
			i = comma + 1;
			while (i < n) {
				while (i < n && /[\s,]/.test(text[i])) i++;
				if (text[i] === '}') { i++; break; }
				var eq = text.indexOf('=', i);
				var name = text.slice(i, eq).trim().toLowerCase();
				i = eq + 1;
				while (/\s/.test(text[i])) i++;
				var val = '';
				if (text[i] === '{') {
					var depth = 0, s = i;
					for (; i < n; i++) { if (text[i] === '{') depth++; else if (text[i] === '}') { depth--; if (depth === 0) break; } }
					val = text.slice(s + 1, i); i++;
				} else if (text[i] === '"') {
					var d = 0, s2 = ++i;
					for (; i < n; i++) { if (text[i] === '{') d++; else if (text[i] === '}') d--; else if (text[i] === '"' && d === 0) break; }
					val = text.slice(s2, i); i++;
				} else {
					var s3 = i;
					while (i < n && !/[,}\s]/.test(text[i])) i++;
					val = text.slice(s3, i);
				}
				e[name] = val.trim();
			}
			out[key] = e;
		}
		return out;
	}

	// ---------- LaTeX to plain text ----------
	var ACC = { '"': '\u0308', "'": '\u0301', '`': '\u0300', '^': '\u0302', '~': '\u0303', 'c': '\u0327', 'v': '\u030C', '=': '\u0304' };
	function tex(s) {
		return (s || '')
			.replace(/\\([`'"^~=cv])\s*\{?\\?([A-Za-z])\}?/g, function (_, a, ch) { return (ch + ACC[a]).normalize('NFC'); })
			.replace(/\\&/g, '&').replace(/~/g, '\u00a0').replace(/--/g, '\u2013')
			.replace(/\\[a-zA-Z]+\s*/g, '').replace(/[{}$]/g, '').replace(/\s+/g, ' ').trim();
	}
	function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

	function authors(raw) {
		return raw.split(/\s+and\s+/).map(function (a) {
			var last, first;
			if (a.indexOf(',') >= 0) { var p = a.split(','); last = p[0]; first = p.slice(1).join(','); }
			else { var w = a.trim().split(/\s+/); last = w.pop(); first = w.join(' '); }
			last = tex(last); first = tex(first);
			var initials = first.split(/[\s\u00a0]+/).filter(Boolean).map(function (w) {
				return w.split('-').map(function (x) { return /\.$/.test(x) || x.length === 1 ? x.replace(/\.?$/, '.') : x[0] + '.'; }).join('-');
			}).join('\u00a0');
			return { last: last, text: (initials ? initials + '\u00a0' : '') + last };
		});
	}
	function isMine(e) { return authors(e.author || '').some(function (a) { return a.last === ME; }); }
	function isPreprint(e) { return /arxiv e-prints/i.test(e.journal || '') || !e.journal; }
	function date(e) { return (parseInt(e.year, 10) || 0) * 12 + (MONTHS[(e.month || '').toLowerCase().slice(0, 3)] || 0); }

	// ---------- one list item ----------
	function render(e) {
		var list = authors(e.author || '');
		if (list.length > MAX_AUTHORS) {
			var shown = list.slice(0, MAX_AUTHORS - 2);
			var me = list.filter(function (a) { return a.last === ME; })[0];
			if (me && shown.indexOf(me) < 0) shown.push({ last: '', text: '\u2026' }, me);
			list = shown.concat([{ last: '', text: 'et al.' }]);
		}
		var names = list.map(function (a) { return a.last === ME ? '<strong>' + esc(a.text) + '</strong>' : esc(a.text); }).join(', ');
		if (e.authororder === 'alphabetical') names += '<sup>*</sup>';

		var venue;
		if (isPreprint(e)) venue = e.note ? esc(tex(e.note)).replace(/(The Astrophysical Journal[\w ]*|Physical Review \w+|Monthly Notices[\w ]*)/, '<em>$1</em>') : 'arXiv preprint';
		else venue = '<em>' + esc(JOURNALS[e.journal] || tex(e.journal)) + '</em>';
		venue += ' (' + esc(e.year || '') + ')';

		var links = [];
		if (e.eprint) links.push('<a href="https://arxiv.org/abs/' + esc(e.eprint) + '">arXiv:' + esc(e.eprint) + '</a>');
		if (e.doi && !/^10\.48550\//.test(e.doi)) links.push('<a href="https://doi.org/' + esc(e.doi) + '">DOI</a>');
		if (e.adsurl) links.push('<a href="' + esc(e.adsurl) + '">ADS</a>');

		return '<li><span class="pub-title">' + esc(tex(e.title)) + '</span>' +
			'<span class="pub-authors">' + names + '</span>' +
			'<span class="pub-venue">' + venue + (links.length ? ' \u00b7 ' + links.join(' \u00b7 ') : '') + '</span></li>';
	}

	function fill(ul, entries) {
		ul.innerHTML = entries.length ? entries.map(render).join('') : '<li class="pub-missing">No entries found in ref.bib.</li>';
	}

	fetch('ref.bib', { cache: 'no-cache' }).then(function (r) {
		if (!r.ok) throw new Error(r.status);
		return r.text();
	}).then(function (text) {
		var bib = parse(text), all = Object.keys(bib).map(function (k) { return bib[k]; });
		var newest = function (a, b) { return date(b) - date(a); };

		document.querySelectorAll('[data-bib-mine]').forEach(function (ul) {
			var want = ul.getAttribute('data-bib-mine');
			fill(ul, all.filter(function (e) { return isMine(e) && (want === 'preprints') === isPreprint(e); }).sort(newest));
		});

		document.querySelectorAll('[data-bib-keys]').forEach(function (ul) {
			var keys = ul.getAttribute('data-bib-keys').split(/[\s,]+/).filter(Boolean);
			keys.filter(function (k) { return !bib[k]; }).forEach(function (k) { console.warn('ref.bib: no entry with key', k); });
			var entries = keys.map(function (k) { return bib[k]; }).filter(Boolean);
			entries.sort(function (a, b) { return (isMine(b) - isMine(a)) || newest(a, b); });
			fill(ul, entries);
		});
	}).catch(function (err) {
		console.warn('Could not load ref.bib:', err);
		document.querySelectorAll('[data-bib-mine], [data-bib-keys]').forEach(function (ul) {
			ul.innerHTML = '<li class="pub-missing">The paper list could not be loaded. See <a href="https://inspirehep.net/authors/1947312">INSPIRE</a>.</li>';
		});
	});
})();
