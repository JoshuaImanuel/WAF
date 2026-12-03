import { useState, useEffect, useCallback } from 'react';
import { Shield, AlertCircle, Terminal, Activity, Clock, ArrowUpDown, Lock, LogOut, Ban, Unlock, Plus, Power, Trash2 } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

function App() {
    const [token, setToken] = useState(localStorage.getItem('waf_token') || '');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loginError, setLoginError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const [logs, setLogs] = useState([]);
    const [blockedIPs, setBlockedIPs] = useState([]);
    const [detectionRules, setDetectionRules] = useState([]);
    const [blacklistLoading, setBlacklistLoading] = useState(true);
    const [blacklistError, setBlacklistError] = useState('');
    const [rulesLoading, setRulesLoading] = useState(true);
    const [rulesError, setRulesError] = useState('');
    const [alamatIPInput, setAlamatIPInput] = useState('');
    const [alasanInput, setAlasanInput] = useState('');
    const [ruleNameInput, setRuleNameInput] = useState('');
    const [rulePatternInput, setRulePatternInput] = useState('');
    const [ruleCategoryInput, setRuleCategoryInput] = useState('');
    const [isAddingIP, setIsAddingIP] = useState(false);
    const [isAddingRule, setIsAddingRule] = useState(false);
    const [blockingIP, setBlockingIP] = useState('');
    const [unblockingID, setUnblockingID] = useState('');
    const [togglingRuleID, setTogglingRuleID] = useState('');
    const [deletingRuleID, setDeletingRuleID] = useState('');
    const [sortOrder, setSortOrder] = useState('newest');
    const [stats, setStats] = useState({
        total: 0,
        terakhir: '-',
        dominan: '-'
    });

    const handleLogout = useCallback(() => {
        localStorage.removeItem('waf_token');
        setToken('');
        setLogs([]);
        setBlockedIPs([]);
        setDetectionRules([]);
    }, []);

    const kalkulasiStatistik = (data) => {
        if (data.length === 0) return;
        const total = data.length;
        const waktuTerakhir = new Date(data[0].waktu).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        
        const frekuensi = {};
        let ancamanDominan = data[0].jenisSerangan;
        let maksFrekuensi = 0;
        
        data.forEach(log => {
            frekuensi[log.jenisSerangan] = (frekuensi[log.jenisSerangan] || 0) + 1;
            if (frekuensi[log.jenisSerangan] > maksFrekuensi) {
                maksFrekuensi = frekuensi[log.jenisSerangan];
                ancamanDominan = log.jenisSerangan;
            }
        });
        setStats({ total, terakhir: waktuTerakhir, dominan: ancamanDominan });
    };

    const fetchLogs = useCallback(() => {
        if (!token) return;

        fetch(`${API_BASE_URL}/api/logs`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        })
            .then(response => {
                if (response.status === 401 || response.status === 403) {
                    handleLogout();
                    throw new Error('Session expired');
                }
                return response.json();
            })
            .then(data => {
                setLogs(data);
                kalkulasiStatistik(data);
            })
            .catch(error => console.error("Gagal mengambil data log:", error));
    }, [token, handleLogout]);

    const fetchBlockedIPs = useCallback(async () => {
        if (!token) return;

        try {
            const response = await fetch(`${API_BASE_URL}/api/blocked-ips`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.status === 401 || response.status === 403) {
                handleLogout();
                throw new Error('Session expired. Please sign in again.');
            }

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || 'Unable to load the IP blacklist.');
            }
            setBlockedIPs(data);
        } catch (error) {
            if (error.message !== 'Session expired. Please sign in again.') {
                setBlacklistError(error.message);
                console.error('Gagal mengambil blacklist IP:', error);
            }
        } finally {
            setBlacklistLoading(false);
        }
    }, [token, handleLogout]);

    const fetchDetectionRules = useCallback(async () => {
        if (!token) return;

        try {
            const response = await fetch(`${API_BASE_URL}/api/rules`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.status === 401 || response.status === 403) {
                handleLogout();
                throw new Error('Session expired. Please sign in again.');
            }

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || 'Unable to load detection rules.');
            }
            setDetectionRules(data);
        } catch (error) {
            if (error.message !== 'Session expired. Please sign in again.') {
                setRulesError(error.message);
                console.error('Gagal mengambil aturan deteksi:', error);
            }
        } finally {
            setRulesLoading(false);
        }
    }, [token, handleLogout]);

    useEffect(() => {
        if (!token) return;
        fetchLogs();
        const blacklistFetch = setTimeout(fetchBlockedIPs, 0);
        const rulesFetch = setTimeout(fetchDetectionRules, 0);
        const interval = setInterval(fetchLogs, 5000);
        return () => {
            clearTimeout(blacklistFetch);
            clearTimeout(rulesFetch);
            clearInterval(interval);
        };
    }, [token, fetchLogs, fetchBlockedIPs, fetchDetectionRules]);

    const createBlockedIP = async (alamatIP, alasan) => {
        const response = await fetch(`${API_BASE_URL}/api/blocked-ips`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ alamatIP, alasan })
        });
        if (response.status === 401 || response.status === 403) {
            handleLogout();
            throw new Error('Session expired. Please sign in again.');
        }

        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.message || 'Unable to block this IP address.');
        }
        setBlockedIPs(current => [data, ...current]);
    };

    const handleBlockFromLog = async (log) => {
        setBlockingIP(log.alamatIP);
        setBlacklistError('');
        try {
            await createBlockedIP(log.alamatIP, `Security event: ${log.jenisSerangan}`);
        } catch (error) {
            if (error.message !== 'Session expired. Please sign in again.') {
                setBlacklistError(error.message);
                console.error('Gagal memblokir IP dari security log:', error);
            }
        } finally {
            setBlockingIP('');
        }
    };

    const handleManualBlock = async (event) => {
        event.preventDefault();
        setIsAddingIP(true);
        setBlacklistError('');
        try {
            await createBlockedIP(alamatIPInput, alasanInput);
            setAlamatIPInput('');
            setAlasanInput('');
        } catch (error) {
            if (error.message !== 'Session expired. Please sign in again.') {
                setBlacklistError(error.message);
                console.error('Gagal menambahkan IP ke blacklist:', error);
            }
        } finally {
            setIsAddingIP(false);
        }
    };

    const handleUnblock = async (id) => {
        setUnblockingID(id);
        setBlacklistError('');
        try {
            const response = await fetch(`${API_BASE_URL}/api/blocked-ips/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.status === 401 || response.status === 403) {
                handleLogout();
                throw new Error('Session expired. Please sign in again.');
            }

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || 'Unable to unblock this IP address.');
            }
            setBlockedIPs(current => current.filter(entry => entry._id !== id));
        } catch (error) {
            if (error.message !== 'Session expired. Please sign in again.') {
                setBlacklistError(error.message);
                console.error('Gagal melepas blokir IP:', error);
            }
        } finally {
            setUnblockingID('');
        }
    };

    const handleCreateRule = async (event) => {
        event.preventDefault();
        setIsAddingRule(true);
        setRulesError('');
        try {
            const response = await fetch(`${API_BASE_URL}/api/rules`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    nama: ruleNameInput,
                    pattern: rulePatternInput,
                    kategori: ruleCategoryInput
                })
            });
            if (response.status === 401 || response.status === 403) {
                handleLogout();
                throw new Error('Session expired. Please sign in again.');
            }

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || 'Unable to add detection rule.');
            }
            setDetectionRules(current => [data, ...current]);
            setRuleNameInput('');
            setRulePatternInput('');
            setRuleCategoryInput('');
        } catch (error) {
            if (error.message !== 'Session expired. Please sign in again.') {
                setRulesError(error.message);
                console.error('Gagal menambahkan aturan deteksi:', error);
            }
        } finally {
            setIsAddingRule(false);
        }
    };

    const handleToggleRule = async (id) => {
        setTogglingRuleID(id);
        setRulesError('');
        try {
            const response = await fetch(`${API_BASE_URL}/api/rules/${id}/toggle`, {
                method: 'PATCH',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.status === 401 || response.status === 403) {
                handleLogout();
                throw new Error('Session expired. Please sign in again.');
            }

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || 'Unable to update detection rule.');
            }
            setDetectionRules(current => current.map(rule => rule._id === id ? data : rule));
        } catch (error) {
            if (error.message !== 'Session expired. Please sign in again.') {
                setRulesError(error.message);
                console.error('Gagal mengubah status aturan deteksi:', error);
            }
        } finally {
            setTogglingRuleID('');
        }
    };

    const handleDeleteRule = async (id) => {
        setDeletingRuleID(id);
        setRulesError('');
        try {
            const response = await fetch(`${API_BASE_URL}/api/rules/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.status === 401 || response.status === 403) {
                handleLogout();
                throw new Error('Session expired. Please sign in again.');
            }

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || 'Unable to delete detection rule.');
            }
            setDetectionRules(current => current.filter(rule => rule._id !== id));
        } catch (error) {
            if (error.message !== 'Session expired. Please sign in again.') {
                setRulesError(error.message);
                console.error('Gagal menghapus aturan deteksi:', error);
            }
        } finally {
            setDeletingRuleID('');
        }
    };


    const handleLogin = async (e) => {
        e.preventDefault();
        setLoginError('');
        setIsLoading(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (!response.ok) {
                setLoginError(data.message || 'Authentication failed.');
            } else {
                localStorage.setItem('waf_token', data.token);
                setToken(data.token);
                setUsername('');
                setPassword('');
            }
        } catch {
            setLoginError('Unable to connect to WAF server.');
        } finally {
            setIsLoading(false);
        }
    };

    const getBadgeStyle = (jenis) => {
        switch(jenis) {
            case 'SQL Injection': return 'text-red-400 bg-red-400/10 border-red-400/20';
            case 'XSS': return 'text-amber-400 bg-amber-400/10 border-amber-400/20';
            case 'Path Traversal': return 'text-orange-400 bg-orange-400/10 border-orange-400/20';
            case 'Honeypot Triggered': return 'text-purple-400 bg-purple-400/10 border-purple-400/20';
            case 'Rate Limit Exceeded': return 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20';
            default: return 'text-zinc-400 bg-zinc-400/10 border-zinc-400/20';
        }
    };

    // Tampilan Login Gate jika belum terautentikasi
    if (!token) {
        return (
            <div className="min-h-screen bg-zinc-950 text-zinc-300 font-sans flex items-center justify-center px-4 selection:bg-zinc-800">
                <div className="w-full max-w-sm bg-zinc-900/50 border border-zinc-800/80 rounded-xl p-6 space-y-6">
                    <div className="flex flex-col items-center text-center space-y-2">
                        <div className="p-2.5 bg-zinc-900 border border-zinc-800 rounded-lg">
                            <Lock className="w-5 h-5 text-zinc-100" />
                        </div>
                        <h1 className="text-base font-semibold text-zinc-100 tracking-wide">WAF Console Access</h1>
                        <p className="text-xs text-zinc-500">Authenticate to view security telemetry</p>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-4">
                        {loginError && (
                            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400 text-center">
                                {loginError}
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-zinc-400">Username</label>
                            <input
                                type="text"
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-200 focus:outline-none focus:border-zinc-600 transition-colors"
                                placeholder="admin"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-zinc-400">Password</label>
                            <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-200 focus:outline-none focus:border-zinc-600 transition-colors"
                                placeholder="••••••••"
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full py-2 px-4 bg-zinc-100 hover:bg-zinc-200 text-zinc-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                            {isLoading ? 'Authenticating...' : 'Sign In'}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    const sortedLogs = [...logs].sort((a, b) => {
        if (sortOrder === 'newest') {
            return new Date(b.waktu) - new Date(a.waktu);
        } else {
            return new Date(a.waktu) - new Date(b.waktu);
        }
    });

    const handleExportLogs = (format) => {
        if (sortedLogs.length === 0) return;

        const now = new Date();
        const date = [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, '0'),
            String(now.getDate()).padStart(2, '0')
        ].join('-');
        const isCsv = format === 'csv';
        const content = isCsv
            ? [
                ['Timestamp', 'Event Type', 'Target Path', 'Source IP'],
                ...sortedLogs.map(log => [log.waktu, log.jenisSerangan, log.targetURL, log.alamatIP])
            ]
                .map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(','))
                .join('\r\n')
            : JSON.stringify(sortedLogs, null, 2);
        const blob = new Blob([content], {
            type: isCsv ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'
        });
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = `waf-forensic-logs-${date}.${format}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
    };

    return (
        <div className="min-h-screen bg-zinc-950 text-zinc-300 font-sans selection:bg-zinc-800">
            <header className="border-b border-zinc-800/80 bg-zinc-950/50 sticky top-0 z-10 backdrop-blur-sm">
                <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-1.5 bg-zinc-900 border border-zinc-800 rounded-md">
                            <Shield className="w-5 h-5 text-zinc-100" />
                        </div>
                        <h1 className="text-sm font-semibold text-zinc-100 tracking-wide">WAF Console</h1>
                        <span className="text-zinc-700 mx-2">/</span>
                        <span className="text-xs font-mono text-zinc-500">production-env</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 px-3 py-1 bg-zinc-900 border border-zinc-800 rounded-full">
                            <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
                            <span className="text-xs font-medium text-zinc-300">System Online</span>
                        </div>
                        <button
                            onClick={handleLogout}
                            className="flex items-center gap-1.5 px-3 py-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-md text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
                            title="Sign Out"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Logout</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-xl p-5 flex flex-col justify-between">
                        <div className="flex items-center gap-2 text-zinc-500 mb-2">
                            <Activity className="w-4 h-4" />
                            <h3 className="text-xs font-semibold uppercase tracking-wider">Total Threats Blocked</h3>
                        </div>
                        <p className="text-3xl font-bold text-zinc-100">{stats.total}</p>
                    </div>
                    
                    <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-xl p-5 flex flex-col justify-between">
                        <div className="flex items-center gap-2 text-zinc-500 mb-2">
                            <AlertCircle className="w-4 h-4" />
                            <h3 className="text-xs font-semibold uppercase tracking-wider">Top Attack Vector</h3>
                        </div>
                        <p className="text-xl font-semibold text-zinc-100 truncate">{stats.dominan}</p>
                    </div>

                    <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-xl p-5 flex flex-col justify-between">
                        <div className="flex items-center gap-2 text-zinc-500 mb-2">
                            <Clock className="w-4 h-4" />
                            <h3 className="text-xs font-semibold uppercase tracking-wider">Latest Incident</h3>
                        </div>
                        <p className="text-xl font-mono text-zinc-100">{stats.terakhir}</p>
                    </div>
                </div>

                <section className="bg-zinc-900/30 border border-zinc-800/80 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center gap-2 bg-zinc-900/50">
                        <Ban className="w-4 h-4 text-zinc-400" />
                        <h2 className="text-sm font-semibold text-zinc-200">Active IP Blacklist</h2>
                        <span className="ml-auto text-xs font-mono text-zinc-500">{blockedIPs.length} active</span>
                    </div>

                    <form onSubmit={handleManualBlock} className="p-5 border-b border-zinc-800/80 grid grid-cols-1 md:grid-cols-[1fr_1.5fr_auto] gap-3">
                        <input
                            type="text"
                            required
                            value={alamatIPInput}
                            onChange={(event) => setAlamatIPInput(event.target.value)}
                            placeholder="IPv4 or IPv6 address"
                            aria-label="IP address to block"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                        />
                        <input
                            type="text"
                            required
                            value={alasanInput}
                            onChange={(event) => setAlasanInput(event.target.value)}
                            placeholder="Reason for blocking"
                            aria-label="Reason for blocking IP"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                        />
                        <button
                            type="submit"
                            disabled={isAddingIP}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                            <Ban className="w-3.5 h-3.5" />
                            {isAddingIP ? 'Blocking...' : 'Block IP'}
                        </button>
                    </form>

                    {blacklistError && (
                        <div role="alert" className="mx-5 mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400">
                            {blacklistError}
                        </div>
                    )}

                    <div className="divide-y divide-zinc-800/50">
                        {blacklistLoading && blockedIPs.length === 0 ? (
                            <p className="px-5 py-6 text-center text-xs text-zinc-500">Loading active blacklist...</p>
                        ) : blockedIPs.length === 0 ? (
                            <p className="px-5 py-6 text-center text-xs text-zinc-500">No active IP blocks.</p>
                        ) : (
                            blockedIPs.map(entry => (
                                <div key={entry._id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-mono text-zinc-200">{entry.alamatIP}</p>
                                        <p className="mt-1 text-xs text-zinc-500">{entry.alasan}</p>
                                    </div>
                                    <span className="text-[11px] font-mono text-zinc-600">
                                        {new Date(entry.waktuBlokir).toLocaleString('id-ID', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleUnblock(entry._id)}
                                        disabled={unblockingID === entry._id}
                                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-md text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        <Unlock className="w-3.5 h-3.5" />
                                        {unblockingID === entry._id ? 'Unblocking...' : 'Unblock'}
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </section>

                <section className="bg-zinc-900/30 border border-zinc-800/80 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center gap-2 bg-zinc-900/50">
                        <Activity className="w-4 h-4 text-zinc-400" />
                        <h2 className="text-sm font-semibold text-zinc-200">Dynamic Detection Rules</h2>
                        <span className="ml-auto text-xs font-mono text-zinc-500">
                            {detectionRules.filter(rule => rule.aktif).length} active
                        </span>
                    </div>

                    <form onSubmit={handleCreateRule} className="p-5 border-b border-zinc-800/80 grid grid-cols-1 md:grid-cols-[1fr_1.5fr_1fr_auto] gap-3">
                        <input
                            type="text"
                            required
                            value={ruleNameInput}
                            onChange={(event) => setRuleNameInput(event.target.value)}
                            placeholder="Rule name"
                            aria-label="Detection rule name"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                        />
                        <input
                            type="text"
                            required
                            value={rulePatternInput}
                            onChange={(event) => setRulePatternInput(event.target.value)}
                            placeholder="Regex pattern (e.g. /admin\\/debug)"
                            aria-label="Detection rule regex pattern"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                        />
                        <input
                            type="text"
                            required
                            value={ruleCategoryInput}
                            onChange={(event) => setRuleCategoryInput(event.target.value)}
                            placeholder="Category"
                            aria-label="Detection rule category"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                        />
                        <button
                            type="submit"
                            disabled={isAddingRule}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            {isAddingRule ? 'Adding...' : 'Add Rule'}
                        </button>
                    </form>

                    {rulesError && (
                        <div role="alert" className="mx-5 mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400">
                            {rulesError}
                        </div>
                    )}

                    <div className="divide-y divide-zinc-800/50">
                        {rulesLoading && detectionRules.length === 0 ? (
                            <p className="px-5 py-6 text-center text-xs text-zinc-500">Loading detection rules...</p>
                        ) : detectionRules.length === 0 ? (
                            <p className="px-5 py-6 text-center text-xs text-zinc-500">No detection rules configured.</p>
                        ) : (
                            detectionRules.map(rule => (
                                <div key={rule._id} className="px-5 py-3 flex flex-col lg:flex-row lg:items-center gap-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <p className="text-xs font-medium text-zinc-200">{rule.nama}</p>
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border ${rule.aktif ? 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20' : 'text-zinc-500 bg-zinc-500/10 border-zinc-500/20'}`}>
                                                {rule.aktif ? 'Active' : 'Disabled'}
                                            </span>
                                        </div>
                                        <code className="mt-1 block text-xs font-mono text-zinc-500 break-all">/{rule.pattern}/i</code>
                                    </div>
                                    <span className={`inline-flex w-fit items-center px-2 py-0.5 rounded text-[11px] font-bold border ${getBadgeStyle(rule.kategori)}`}>
                                        {rule.kategori}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleToggleRule(rule._id)}
                                            disabled={togglingRuleID === rule._id || deletingRuleID === rule._id}
                                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-md text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                            <Power className="w-3.5 h-3.5" />
                                            {togglingRuleID === rule._id ? 'Updating...' : rule.aktif ? 'Disable' : 'Enable'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteRule(rule._id)}
                                            disabled={deletingRuleID === rule._id || togglingRuleID === rule._id}
                                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-zinc-950 hover:bg-red-500/10 border border-zinc-800 hover:border-red-500/30 rounded-md text-xs text-zinc-400 hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            {deletingRuleID === rule._id ? 'Deleting...' : 'Delete'}
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </section>

                <div className="bg-zinc-900/30 border border-zinc-800/80 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between bg-zinc-900/50">
                        <div className="flex items-center gap-2">
                            <Terminal className="w-4 h-4 text-zinc-400" />
                            <h2 className="text-sm font-semibold text-zinc-200">Security Events Log</h2>
                        </div>
                        
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1">
                                <ArrowUpDown className="w-3 h-3 text-zinc-500" />
                                <select 
                                    className="bg-transparent text-xs text-zinc-300 font-medium outline-none cursor-pointer"
                                    value={sortOrder}
                                    onChange={(e) => setSortOrder(e.target.value)}
                                >
                                    <option value="newest" className="bg-zinc-900">Terbaru</option>
                                    <option value="oldest" className="bg-zinc-900">Terlama</option>
                                </select>
                            </div>

                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => handleExportLogs('csv')}
                                    disabled={sortedLogs.length === 0}
                                    className="px-2.5 py-1 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-md text-xs text-zinc-300 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    CSV
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleExportLogs('json')}
                                    disabled={sortedLogs.length === 0}
                                    className="px-2.5 py-1 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-md text-xs text-zinc-300 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    JSON
                                </button>
                            </div>
                            
                            <div className="flex items-center gap-1.5 text-xs text-zinc-500 font-mono border-l border-zinc-800 pl-4">
                                <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 animate-pulse"></span>
                                Live Sync
                            </div>
                        </div>
                    </div>
                    
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-zinc-800/50 bg-zinc-900/20 text-xs uppercase tracking-wider text-zinc-500">
                                    <th className="px-5 py-3 font-medium">Timestamp</th>
                                    <th className="px-5 py-3 font-medium">Event Type</th>
                                    <th className="px-5 py-3 font-medium">Target Path</th>
                                    <th className="px-5 py-3 font-medium">Source IP</th>
                                    <th className="px-5 py-3 font-medium text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-800/50 text-sm">
                                {sortedLogs.length === 0 ? (
                                    <tr>
                                        <td colSpan="5" className="px-5 py-8 text-center text-zinc-500">
                                            No security events recorded.
                                        </td>
                                    </tr>
                                ) : (
                                    sortedLogs.map((log, index) => (
                                        <tr key={index} className="hover:bg-zinc-800/20 transition-colors group">
                                            <td className="px-5 py-3 whitespace-nowrap text-zinc-400 font-mono text-xs">
                                                {new Date(log.waktu).toLocaleString('id-ID', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second:'2-digit' })}
                                            </td>
                                            <td className="px-5 py-3 whitespace-nowrap">
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${getBadgeStyle(log.jenisSerangan)}`}>
                                                    {log.jenisSerangan}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3 font-mono text-xs text-zinc-300 break-all">
                                                {log.targetURL}
                                            </td>
                                            <td className="px-5 py-3 font-mono text-xs text-zinc-400 group-hover:text-zinc-200 transition-colors">
                                                {log.alamatIP}
                                            </td>
                                            <td className="px-5 py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => handleBlockFromLog(log)}
                                                    disabled={!log.alamatIP || blockingIP === log.alamatIP || blockedIPs.some(entry => entry.alamatIP === log.alamatIP)}
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-md text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                >
                                                    <Ban className="w-3.5 h-3.5" />
                                                    {blockedIPs.some(entry => entry.alamatIP === log.alamatIP) ? 'Blocked' : blockingIP === log.alamatIP ? 'Blocking...' : 'Block IP'}
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

            </main>
        </div>
    );
}

export default App;