import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../api/api.js';
import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';

const PALETTE = ['#14532D', '#D97706', '#B45309', '#15803D', '#78716C', '#44403C'];

export default function AdminAnalytics({ t }) {
  useLanguage();
  const [centres, setCentres] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/centres').catch(() => ({ data: [] })),
      api.get('/complaints').catch(() => ({ data: [] })),
      api.get('/admin/payment-requests').catch(() => ({ data: [] })),
    ])
      .then(([cRes, compRes, pRes]) => {
        if (!active) return;
        setCentres(Array.isArray(cRes.data) ? cRes.data : []);
        setComplaints(Array.isArray(compRes.data) ? compRes.data : []);
        setPayments(Array.isArray(pRes.data) ? pRes.data : []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const topDistricts = useMemo(() => {
    const map = {};
    centres.forEach((c) => {
      const d = c.district || 'Unknown';
      map[d] = (map[d] || 0) + 1;
    });
    return Object.entries(map)
      .map(([district, count]) => ({ district, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [centres]);

  const complaintCats = useMemo(() => {
    const map = {};
    complaints.forEach((c) => {
      const cat = (c.category || 'other').replace(/_/g, ' ');
      map[cat] = (map[cat] || 0) + 1;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [complaints]);

  const paymentDist = useMemo(() => {
    const map = {};
    payments.forEach((p) => {
      const st = (p.paymentStatus || 'pending').replace(/_/g, ' ');
      map[st] = (map[st] || 0) + 1;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [payments]);

  if (loading) {
    return <div className="card text-p2 text-muted">{t('common.loading')}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <h2 className="text-h3 text-ink">{tx("Top Districts by Active DPC Centres")}</h2>
        <p className="text-small text-muted">{tx("Total active centres loaded: {p0}", { p0: centres.length })}</p>
        <div className="mt-4 h-72 w-full">
          {topDistricts.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topDistricts} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DDD5C7" />
                <XAxis dataKey="district" tick={{ fontSize: 11, fill: '#57534E' }} angle={-20} textAnchor="end" />
                <YAxis tick={{ fontSize: 11, fill: '#57534E' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#14532D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="p-6 text-center text-p2 text-muted">{tx("No centre data available.")}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="card">
          <h2 className="text-h3 text-ink">{tx("Complaints by Category")}</h2>
          <div className="mt-4 h-64 w-full">
            {complaintCats.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={complaintCats} dataKey="value" nameKey="name" outerRadius={85} label>
                    {complaintCats.map((_, idx) => (
                      <Cell key={idx} fill={PALETTE[idx % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="p-6 text-center text-p2 text-muted">{tx("No complaints recorded yet.")}</p>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="text-h3 text-ink">{tx("Payment Requests Status")}</h2>
          <div className="mt-4 h-64 w-full">
            {paymentDist.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={paymentDist} dataKey="value" nameKey="name" outerRadius={85} label>
                    {paymentDist.map((_, idx) => (
                      <Cell key={idx} fill={PALETTE[(idx + 1) % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="p-6 text-center text-p2 text-muted">{tx("No payment requests recorded yet.")}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
