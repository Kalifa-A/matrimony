"use client";
import React, { useState, useEffect } from 'react';
import { Link, useRouter } from '@/navigation';
import { useSearchParams } from 'next/navigation';
import { Heart, MapPin, GraduationCap, Lock, Flower2, Search, Briefcase, IndianRupee, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { authFetch, clearUserAuth, getStoredUser, resolvePhotoUrl, verifyUserSession } from '@/lib/userAuth';

interface Profile {
  _id: string;
  name: string;
  age: number;
  education: string;
  location: string;
  profilePhoto?: string;
  maritalStatus: string;
  job: string;
  salary: string;
  gender: string;
  assets?: string;
}

export default function SearchResultsContent() {
  const t = useTranslations('Search');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const searchParams = useSearchParams();
  if (!searchParams) return null; // Safety check for prerendering

  const [ageMin, setAgeMin] = useState('');
  const [ageMax, setAgeMax] = useState('');
  const [city, setCity] = useState(t('options.allCities'));
  const [targetGender, setTargetGender] = useState('');
  const [maritalStatus, setMaritalStatus] = useState(t('options.anyStatus'));
  const [education, setEducation] = useState(t('options.allEducation'));
  const [salary, setSalary] = useState(t('options.anySalary'));
  const [job, setJob] = useState('');
  const [assets, setAssets] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const [hasPaid, setHasPaid] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProfiles, setTotalProfiles] = useState(0);
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const getOppositeGender = (userGender?: string) => {
    const normalized = userGender?.trim().toLowerCase();
    if (normalized === 'male') return 'Female';
    if (normalized === 'female') return 'Male';
    return '';
  };

  const fetchProfiles = async (overrideGender?: string, targetPage = 1) => {
    setLoading(true);
    try {
      const effectiveGender = overrideGender !== undefined ? overrideGender : targetGender;
      const query = new URLSearchParams({
        minAge: ageMin,
        maxAge: ageMax,
        location: city !== t('options.allCities') ? city : '',
        gender: effectiveGender,
        maritalStatus: maritalStatus !== t('options.anyStatus') ? maritalStatus : '',
        education: education !== t('options.allEducation') ? education : '',
        salary: salary !== t('options.anySalary') ? salary : '',
        job: job,
        assets: assets,
        page: String(targetPage),
      }).toString();

      const response = await authFetch(`${API_URL}/api/auth/profiles?${query}`);
      if (response.status === 401) {
        clearUserAuth();
        router.replace('/login');
        return;
      }
      const data = await response.json();
      
      if (response.ok) {
        const usersArray = Array.isArray(data) ? data : (data.users && Array.isArray(data.users) ? data.users : []);
        const loggedInUser = getStoredUser();
        const currentId = loggedInUser?._id || loggedInUser?.id;
        const filtered = usersArray.filter((p: any) => {
          if (currentId && p._id === currentId) return false;
          if (effectiveGender && p.gender?.trim().toLowerCase() !== effectiveGender.toLowerCase()) return false;
          return true;
        });
        setProfiles(filtered);
        if (data.pagination) {
          setPage(data.pagination.page || targetPage);
          setTotalPages(Math.max(data.pagination.pages || 1, 1));
          setTotalProfiles(data.pagination.total ?? filtered.length);
        } else {
          setPage(targetPage);
          setTotalPages(1);
          setTotalProfiles(filtered.length);
        }
      }
    } catch (err) {
      console.error("Fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const storedUser = getStoredUser();
    const initialOppositeGender = getOppositeGender(storedUser?.gender);

    if (initialOppositeGender) {
      setTargetGender(initialOppositeGender);
      fetchProfiles(initialOppositeGender);
    }

    const checkSession = async () => {
      const result = await verifyUserSession(API_URL, controller.signal);
      if (!active || result.status === 'aborted') return;

      if (result.status === 'authenticated') {
        setHasPaid(Boolean(result.user.hasPaid));
        const verifiedOppositeGender = getOppositeGender(result.user.gender);
        setTargetGender(verifiedOppositeGender);
        if (!initialOppositeGender || verifiedOppositeGender !== initialOppositeGender) {
          fetchProfiles(verifiedOppositeGender);
        }
      } else if (result.status === 'unauthenticated') {
        clearUserAuth();
        router.replace('/login');
      } else if (storedUser) {
        if (!initialOppositeGender) {
          fetchProfiles('');
        }
      } else {
        // Transient error and no local user hint
        router.replace('/login');
      }
    };

    checkSession();

    return () => {
      active = false;
      controller.abort();
    };
  }, [API_URL, router]);

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      
      <section className="pt-24 pb-10 px-4">
        <div className="max-w-7xl mx-auto text-center">
          <h1 className="text-6xl md:text-8xl font-black tracking-tighter text-gray-900 mb-6">
            {t.rich('title', {
              sukoon: (chunks) => <span className="text-[#9AD872] italic">{chunks}</span>,
            })}
          </h1> 
          <div className="inline-flex items-center gap-2 bg-white border border-gray-100 px-6 py-2 rounded-full shadow-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#9AD872] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#9AD872]"></span>
            </span>
            <p className="text-gray-500 font-bold uppercase tracking-widest text-[10px]">{totalProfiles || profiles.length} {t('profilesOnline')}</p>
          </div>
        </div>
      </section>

      <section className="sticky top-6 z-50 px-4 mb-16">
        <div className="max-w-6xl mx-auto">
          <div className="bg-white/80 backdrop-blur-2xl border border-white rounded-[2.5rem] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.05)]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              
              <div className="bg-gray-50/50 rounded-2xl px-4 py-2 border border-transparent focus-within:bg-white focus-within:border-[#9AD872]/30 transition-all">
                <label className="block text-[9px] font-black uppercase text-gray-400 mb-1">{t('filters.ageRange')}</label>
                <div className="flex items-center gap-2">
                  <input type="number" placeholder={t('filters.min')} value={ageMin} onChange={(e) => setAgeMin(e.target.value)} className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-bold" />
                  <span className="text-gray-300">-</span>
                  <input type="number" placeholder={t('filters.max')} value={ageMax} onChange={(e) => setAgeMax(e.target.value)} className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-bold" />
                </div>
              </div>

              <div className="bg-gray-50/50 rounded-2xl px-4 py-2 border border-transparent focus-within:bg-white focus-within:border-[#9AD872]/30 transition-all">
                <label className="block text-[9px] font-black uppercase text-gray-400 mb-1">{t('filters.location')}</label>
                <select value={city} onChange={(e) => setCity(e.target.value)} className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-bold cursor-pointer">
                  <option value={t('options.allCities')}>{t('options.allCities')}</option>
                  <option value="Chennai">Chennai</option>
                  <option value="Madurai">Madurai</option>
                  <option value="Coimbatore">Coimbatore</option>
                  <option value="Trichy">Trichy</option>
                  <option value="Salem">Salem</option>
                </select>
              </div>

              <div className="bg-gray-50/50 rounded-2xl px-4 py-2 border border-transparent focus-within:bg-white focus-within:border-[#9AD872]/30 transition-all">
                <label className="block text-[9px] font-black uppercase text-gray-400 mb-1">{t('filters.maritalStatus')}</label>
                <select value={maritalStatus} onChange={(e) => setMaritalStatus(e.target.value)} className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-bold cursor-pointer">
                  <option value={t('options.anyStatus')}>{t('options.anyStatus')}</option>
                  <option value="Single">{t('options.single')}</option>
                  <option value="Divorced">{t('options.divorced')}</option>
                  <option value="Widowed">{t('options.widowed')}</option>
                </select>
              </div>

              <div className="flex gap-2">
                <button 
                  onClick={() => setShowMoreFilters(!showMoreFilters)}
                  className={`flex-1 rounded-2xl font-black text-[10px] uppercase tracking-tighter transition-all border ${showMoreFilters ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-900 border-gray-100 hover:border-gray-200'}`}
                >
                  {showMoreFilters ? t('filters.less') : t('filters.more')}
                </button>
                <button 
                  onClick={() => fetchProfiles(undefined, 1)}
                  className="flex-[1.5] bg-[#9AD872] hover:bg-[#8bc963] text-white rounded-2xl font-black text-xs uppercase tracking-tighter shadow-lg shadow-[#9AD872]/30 transition-all hover:-translate-y-0.5 active:scale-95 flex items-center justify-center gap-2"
                >
                  {loading ? "..." : t('filters.search')}
                </button>
              </div>
            </div>

            {showMoreFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3 pt-3 border-t border-gray-50 animate-in fade-in slide-in-from-top-2 duration-300">
                <div className="bg-gray-50/50 rounded-2xl px-4 py-2 border border-transparent focus-within:bg-white focus-within:border-[#9AD872]/30 transition-all">
                  <label className="block text-[9px] font-black uppercase text-gray-400 mb-1">{t('filters.education')}</label>
                  <select value={education} onChange={(e) => setEducation(e.target.value)} className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-bold cursor-pointer">
                    <option value={t('options.allEducation')}>{t('options.allEducation')}</option>
                    <option value="Master's">{t('options.masters')}</option>
                    <option value="Bachelor's">{t('options.bachelors')}</option>
                    <option value="Doctorate">{t('options.doctorate')}</option>
                    <option value="Diploma">{t('options.diploma')}</option>
                    <option value="High School">{t('options.highSchool')}</option>
                  </select>
                </div>

                <div className="bg-gray-50/50 rounded-2xl px-4 py-2 border border-transparent focus-within:bg-white focus-within:border-[#9AD872]/30 transition-all">
                  <label className="block text-[9px] font-black uppercase text-gray-400 mb-1">{t('filters.profession')}</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Engineer" 
                    value={job} 
                    onChange={(e) => setJob(e.target.value)} 
                    className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-bold" 
                  />
                </div>

                <div className="bg-gray-50/50 rounded-2xl px-4 py-2 border border-transparent focus-within:bg-white focus-within:border-[#9AD872]/30 transition-all">
                  <label className="block text-[9px] font-black uppercase text-gray-400 mb-1">{t('filters.salary')}</label>
                  <select value={salary} onChange={(e) => setSalary(e.target.value)} className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-bold cursor-pointer">
                    <option value={t('options.anySalary')}>{t('options.anySalary')}</option>
                    <option value="Below ₹20,000">Below ₹20,000</option>
                    <option value="₹20,000 - ₹50,000">₹20,000 - ₹50,000</option>
                    <option value="₹50,000 - ₹1,00,000">₹50,000 - ₹1,00,000</option>
                    <option value="Above ₹1,00,000">Above ₹1,00,000</option>
                  </select>
                </div>

                <div className="bg-gray-50/50 rounded-2xl px-4 py-2 border border-transparent focus-within:bg-white focus-within:border-[#9AD872]/30 transition-all">
                  <label className="block text-[9px] font-black uppercase text-gray-400 mb-1">{t('filters.assets')}</label>
                  <input 
                    type="text" 
                    placeholder="e.g. House, Land" 
                    value={assets} 
                    onChange={(e) => setAssets(e.target.value)} 
                    className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-bold" 
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-6 pb-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {profiles.map((user) => (
            <div key={user._id} className="group relative bg-white rounded-[3rem] p-3 shadow-sm hover:shadow-2xl transition-all duration-500 border border-gray-100">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[2.5rem]">
                {user.profilePhoto ? (
                  <img 
                    src={resolvePhotoUrl(user.profilePhoto, API_URL)} 
                    alt={user.name}
                    className={`absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 ${!hasPaid ? 'blur-2xl scale-110' : ''}`}
                  />
                ) : (
                  <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex flex-col items-center justify-center p-6 text-center">
                    <div className="w-20 h-20 rounded-full bg-white flex items-center justify-center shadow-lg shadow-gray-200/50 mb-4 text-gray-400 group-hover:scale-110 transition-transform duration-500">
                      <svg className="w-10 h-10 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 bg-white/80 border border-gray-100/50 px-3 py-1.5 rounded-full shadow-sm">
                      Photo Not Uploaded
                    </span>
                  </div>
                )}
                <div className="absolute top-5 left-5">
                  <span className="bg-white/20 backdrop-blur-md border border-white/30 text-white text-[9px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
                    {user.maritalStatus}
                  </span>
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-80"></div>
                <div className="absolute inset-0 p-8 flex flex-col justify-end">
                  {!hasPaid ? (
                    <div className="text-center mb-auto mt-auto">
                       <Link href="/payment" className="inline-flex items-center gap-2 bg-[#9AD872] text-white px-6 py-3 rounded-full text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-transform">
                        <Lock size={12} /> {t('unlock')}
                      </Link>
                    </div>
                  ) : null}
                  <div className="space-y-1">
                    <h2 className="text-3xl font-black text-white leading-none">
                      {user.name}, <span className="font-medium text-[#9AD872]">{user.age}</span>
                    </h2>
                    <p className="text-white/70 text-[11px] font-bold uppercase tracking-widest flex items-center gap-2">
                      <MapPin size={12} className="text-[#9AD872]" /> {user.location}
                    </p>
                  </div>
                  <div className="max-h-0 opacity-0 group-hover:max-h-20 group-hover:opacity-100 group-hover:mt-4 transition-all duration-500 flex flex-wrap gap-2">
                    <div className="bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-xl text-[10px] font-bold text-white border border-white/10">
                      {user.education}
                    </div>
                  </div>
                  <div className="mt-6 flex gap-3">
                    <Link href={`/profile/${user._id}`} className="flex-1 bg-white text-black py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest text-center hover:bg-[#9AD872] hover:text-white transition-all">
                      {t('viewStory')}
                    </Link>
                    <button className="w-14 h-14 bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl flex items-center justify-center text-white hover:bg-rose-500 transition-all">
                      <Heart size={20} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        {!loading && totalPages > 1 && (
          <div className="mt-14 flex items-center justify-center gap-4">
            <button
              onClick={() => {
                const nextPage = Math.max(1, page - 1);
                fetchProfiles(undefined, nextPage);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              disabled={page <= 1}
              className="px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-widest border border-gray-200 bg-white text-gray-800 hover:border-[#9AD872] hover:text-[#9AD872] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              Previous
            </button>
            <span className="text-xs font-black uppercase tracking-widest text-gray-500">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => {
                const nextPage = Math.min(totalPages, page + 1);
                fetchProfiles(undefined, nextPage);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              disabled={page >= totalPages}
              className="px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-widest bg-[#9AD872] text-white hover:bg-[#8bc963] disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-[#9AD872]/20 transition-all"
            >
              Next
            </button>
          </div>
        )}
        {!loading && profiles.length === 0 && (
          <div className="text-center py-40">
            <Flower2 size={40} className="mx-auto text-gray-100 mb-6" />
            <h3 className="text-2xl font-black text-gray-200 uppercase tracking-widest">{t('noMatches')}</h3>
            <p className="text-gray-400 text-sm mt-2 font-medium">{t('tryAdjusting')}</p>
          </div>
        )}
      </main>
    </div>
  );
}
