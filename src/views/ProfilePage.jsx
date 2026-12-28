import { useState, useRef } from 'react';
import Link from 'next/link';
import { m as motion, AnimatePresence } from 'framer-motion';
import Portal from '@/components/Portal';
import useBackToClose from '@/utils/useBackToClose';
import {
  MapPin, Briefcase, Award, Edit3, Upload, FileCheck,
  Crown, Sun, Moon, Bell, BellOff, Shield, Trash2, X, Plus, Check, LogOut, Mail, Send, HelpCircle, ChevronRight, Eye, MessageSquare
} from 'lucide-react';
import ContactModal from '@/components/ContactModal';
import FeedbackModal from '@/components/FeedbackModal';
import { useUser as useTheme } from '@/components/UserProvider';
import { useDialog } from '@/components/DialogProvider';
import { presetAvatars } from '@/utils/avatar';
import API_BASE_URL from '@/utils/apiConfig';
import SkillPicker from '@/components/SkillPicker';
import InstallApp from '@/components/InstallApp';

export default function ProfilePage({ user, setUser, onLogout, isAdmin = false }) {
  const { dark, toggleTheme } = useTheme();
  const { notify } = useDialog();
  const [contactOpen, setContactOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const fileInputRef = useRef(null);
  const resumeInputRef = useRef(null);
  const [resumeState, setResumeState] = useState(user.resumeFile ? 'parsed' : 'empty'); // empty | uploading | parsed
  const [resumeName, setResumeName] = useState(user.resumeFile || '');
  const [dragOver, setDragOver] = useState(false);
  const [notifications, setNotifications] = useState(() => localStorage.getItem('bl-notif-enabled') === 'true');
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  useBackToClose(avatarModalOpen, () => setAvatarModalOpen(false));
  useBackToClose(editModalOpen, () => setEditModalOpen(false));
  const [editFormData, setEditFormData] = useState({
    fullName: user.fullName || '',
    designation: user.designation || '',
    company: user.company || '',
    location: user.location || ''
  });
  const [updateLoading, setUpdateLoading] = useState(false);
  const [emailToast, setEmailToast] = useState(false);

  const [skillsEditing, setSkillsEditing] = useState(false);
  const [skillsSaving, setSkillsSaving] = useState(false);
  const [skillsError, setSkillsError] = useState('');

  // Avatar upload handler (custom file)
  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      // For now, we only support preset avatars or URLs in this simple implementation
      // But we can simulate a file upload if we had an endpoint.
      // Let's stick to updating the profile with a mock URL or real one if available.
      const url = URL.createObjectURL(file);
      setUser((u) => ({ ...u, avatar: url }));
      setAvatarModalOpen(false);
    }
  };

  // Avatar preset selection
  const handleAvatarSelect = async (url) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ avatarUrl: url })
      });
      if (res.ok) {
        setUser((u) => ({ ...u, avatar: url, avatarUrl: url }));
        setAvatarModalOpen(false);
      }
    } catch (err) {
      console.error("Failed to update avatar:", err);
    }
  };

  // General profile update handler
  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setUpdateLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        // Admins only have a name here; members also have their job details.
        body: JSON.stringify(isAdmin ? { fullName: editFormData.fullName } : {
          fullName: editFormData.fullName,
          designation: editFormData.designation,
          currentCompany: editFormData.company,
          location: editFormData.location
        })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        notify(data.message || 'Could not save your profile. Please try again.', 'error');
      }
      if (res.ok) {
        const updated = await res.json();
        setUser((u) => ({
          ...u,
          fullName: updated.fullName,
          designation: updated.designation,
          company: updated.currentCompany,
          location: updated.location
        }));
        setEditModalOpen(false);
      }
    } catch (err) {
      console.error("Failed to update profile:", err);
    } finally {
      setUpdateLoading(false);
    }
  };


  // Resume upload handler
  const handleResumeUpload = async (file) => {
    if (!file) return;
    setResumeName(file.name);
    setResumeState('uploading');

    if (resumeInputRef.current) {
      resumeInputRef.current.value = '';
    }

    const formData = new FormData();
    formData.append('resume', file);

    try {
      const res = await fetch(`${API_BASE_URL}/api/users/resume`, {
        method: 'POST',
        headers: {
        },
        body: formData
      });

      if (res.ok) {
        const updatedUser = await res.json();
        setResumeState('parsed');
        setUser((u) => ({
          ...u,
          resumeFile: updatedUser.resumeFileUrl,
          resumeParsed: true,
          skills: updatedUser.skills ? (typeof updatedUser.skills === 'string' ? JSON.parse(updatedUser.skills) : updatedUser.skills) : u.skills
        }));
      } else {
        setResumeState('empty');
        const data = await res.json().catch(() => ({}));
        notify(data.message || 'Could not upload your resume. Please try again.', 'error');
      }
    } catch (err) {
      setResumeState('empty');
      notify('Network error while uploading your resume. Please try again.', 'error');
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    handleResumeUpload(file);
  };

  const sectionCls = `rounded-[20px] border p-5 lg:p-6 ${
    dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark/60 shadow-[var(--shadow-card)]'
  }`;
  const mutedCls = dark ? 'text-dk-text-secondary' : 'text-charcoal-muted';
  const dimCls = dark ? 'text-dk-text-muted' : 'text-charcoal-muted/70';

  const baseDate = user.firstLoginAt || user.createdAt || new Date();
  const expDate = new Date(baseDate);
  expDate.setFullYear(expDate.getFullYear() + 1);
  const dd = String(expDate.getDate()).padStart(2, '0');
  const mm = String(expDate.getMonth() + 1).padStart(2, '0');
  return (
    <>
      <div className="max-w-4xl mx-auto w-full">
      <div className="space-y-5 max-w-2xl mx-auto">
        {/* ===== Profile Card ===== */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
          className={`${sectionCls} text-center rounded-[24px]`}>
          {/* Avatar */}
          <div className="relative inline-block mb-3">
            <img src={user.avatar} alt={user.name}
              className={`w-24 h-24 rounded-full ring-4 ring-forest/10 mx-auto ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark'}`} />
            <button onClick={() => setAvatarModalOpen(true)} aria-label="Change profile photo"
              className="tap-target absolute bottom-0 right-0 w-8 h-8 rounded-full bg-forest text-white flex items-center justify-center shadow-md hover:bg-forest-light transition-colors cursor-pointer"
              id="avatar-edit-btn">
              <Edit3 size={14} />
            </button>
          </div>
          <div className="flex items-center justify-center gap-2">
            <h1 className="font-display font-bold text-xl">{user.fullName}</h1>
            <button 
              onClick={() => {
                setEditFormData({
                  fullName: user.fullName || '',
                  designation: user.designation || '',
                  company: user.company || '',
                  location: user.location || ''
                });
                setEditModalOpen(true);
              }}
              aria-label="Edit profile"
              className={`p-2.5 -m-1 rounded-lg transition ${dark ? 'hover:bg-dk-surface-2 text-dk-text-muted' : 'hover:bg-cream-dark/40 text-charcoal-muted'}`}
              id="profile-edit-trigger"
            >
              <Edit3 size={15} />
            </button>
          </div>
          {isAdmin ? (
            <p className={`text-sm mt-0.5 ${mutedCls}`}>Administrator</p>
          ) : (
            <>
              <p className={`text-sm mt-0.5 ${mutedCls}`}>{user.designation}</p>
              <div className={`flex items-center justify-center gap-1.5 text-sm mt-1 ${mutedCls}`}>
                <Briefcase size={14} />{user.company}
                <span className="mx-1">·</span>
                <MapPin size={14} />{user.location}
              </div>
            </>
          )}
          <p className={`text-[13px] mt-1.5 font-medium ${dark ? 'text-dk-text-muted' : 'text-gray-500'}`}>{user.email}</p>
          {/* Stats — hidden for admin */}
          {!isAdmin && (
            <div className={`flex justify-center gap-6 mt-5 pt-5 border-t ${dark ? 'border-dk-border' : 'border-cream-dark'}`}>
              <Stat value={user.referralsGiven || '0'} label="Referrals Given" dark={dark} />
              <Stat value={user.referralsReceived || '0'} label="Referrals Received" dark={dark} />
              <Stat value={user.trustScore || '0.0'} label="Trust Score" dark={dark} />
            </div>
          )}
        </motion.div>



        {/* ===== Resume Upload (hidden for admin) ===== */}
        {!isAdmin && (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
          className={sectionCls} id="resume-section">
          <h2 className="font-display font-bold text-base mb-3 flex items-center gap-2">
            <Upload size={16} className="text-forest" /> Resume
          </h2>

          {resumeState === 'empty' && (
            <div
              className={`drop-zone rounded-2xl p-8 text-center cursor-pointer ${dragOver ? 'drag-over' : ''}`}
              onClick={() => resumeInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}>
              <Upload size={32} className={`mx-auto mb-3 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
              <p className="text-sm font-medium mb-1">Drag & drop your resume here</p>
              <p className={`text-[12px] ${dimCls}`}>PDF or DOCX · Max 5MB</p>
            </div>
          )}

          {resumeState === 'uploading' && (
            <div className={`rounded-2xl p-6 text-center border ${dark ? 'bg-dk-surface-2 border-dk-border' : 'bg-cream-dark/30 border-cream-dark'}`}>
              <div className="w-10 h-10 rounded-full border-3 border-forest border-t-transparent animate-spin mx-auto mb-3" />
              <p className="text-sm font-medium">Parsing {resumeName}...</p>
            </div>
          )}

          {resumeState === 'parsed' && (
            <div className={`flex items-center gap-3 p-4 rounded-2xl border ${
              dark ? 'bg-forest/10 border-forest/20' : 'bg-forest/[0.04] border-forest/10'
            }`}>
              <div className="w-10 h-10 rounded-xl gradient-forest flex items-center justify-center shrink-0">
                <FileCheck size={18} className="text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold truncate">{resumeName.includes('http') ? 'Uploaded_Resume.pdf' : resumeName}</p>
                <p className="text-[12px] text-forest-glow font-medium flex items-center gap-1"><Check size={11} /> Parsed successfully</p>
              </div>
              {resumeName && (
                <a href={`${API_BASE_URL}/api/users/resume`} target="_blank" rel="noopener noreferrer" id="view-resume-btn"
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-semibold border transition-colors ${
                    dark ? 'border-dk-border text-emerald-400 hover:bg-dk-surface-2' : 'border-forest/20 text-forest hover:bg-forest/5'
                  }`}>
                  <Eye size={15} /> View
                </a>
              )}
              {/* It used to look like "delete" but only hid the card; replacing is what it can do. */}
              <button type="button" onClick={() => resumeInputRef.current?.click()} aria-label="Replace resume" title="Replace resume"
                className={`p-2 rounded-lg transition-colors ${dark ? 'hover:bg-dk-surface-2 text-dk-text-muted' : 'hover:bg-cream-dark/40 text-charcoal-muted'}`}>
                <Upload size={16} />
              </button>
            </div>
          )}

          <input ref={resumeInputRef} type="file" accept=".pdf,.docx" className="hidden"
            onChange={(e) => handleResumeUpload(e.target.files?.[0])} id="resume-file-input" />
        </motion.div>
        )}

        {/* ===== Skills (hidden for admin) ===== */}
        {!isAdmin && (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}
          className={sectionCls}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Award size={16} className="text-forest" /> Skills
            </h2>
            {!skillsEditing && (
              <button
                onClick={() => setSkillsEditing(true)}
                aria-label="Edit skills" className={`p-2.5 -m-1 rounded-lg transition-colors ${dark ? 'hover:bg-dk-surface-2 text-gray-400 hover:text-gray-200' : 'hover:bg-cream-dark/60 text-charcoal-muted hover:text-charcoal'}`}
                title="Edit Skills"
              >
                <Edit3 size={15} />
              </button>
            )}
          </div>
          
          {skillsEditing ? (
            <SkillPicker
              initialSkills={user.skills || []}
              initialPast={user.pastSkills || []}
              intro={false}
              saving={skillsSaving}
              error={skillsError}
              saveLabel={() => 'Save skills'}
              skipLabel="Cancel"
              onSkip={() => { setSkillsEditing(false); setSkillsError(''); }}
              onSave={async ({ skills, pastSkills }) => {
                setSkillsSaving(true);
                setSkillsError('');
                try {
                  const res = await fetch(`${API_BASE_URL}/api/users/profile`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ skills, pastSkills }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) throw new Error(data.message || 'Could not save your skills. Please try again.');
                  const saved = data.data || data;
                  setUser((u) => ({ ...u, skills: saved.skills ?? skills, pastSkills: saved.pastSkills ?? pastSkills }));
                  setSkillsEditing(false);
                } catch (err) {
                  setSkillsError(err.name === 'TypeError' ? 'Network error. Please check your connection and try again.' : err.message);
                } finally {
                  setSkillsSaving(false);
                }
              }}
            />
          ) : (
            <div>
              <div className="flex flex-wrap gap-2">
                {(user.skills || []).map((s) => (
                  <span key={s} className={`text-[12px] font-medium px-3 py-1.5 rounded-full ${
                    dark ? 'bg-forest/15 text-sage border border-forest/20' : 'bg-sage-light/30 text-forest-light'
                  }`}>{s}</span>
                ))}
                {(!user.skills || user.skills.length === 0) && (
                   <p className={`text-sm ${mutedCls}`}>No skills extracted yet. Upload your resume or add manually to see them here.</p>
                )}
              </div>
              {(user.pastSkills || []).length > 0 && (
                <div className="mt-3">
                  <p className={`text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${mutedCls}`}>Past skills · not used for matching</p>
                  <div className="flex flex-wrap gap-2">
                    {user.pastSkills.map((s) => (
                      <span key={s} className={`text-[12px] px-3 py-1.5 rounded-full border ${
                        dark ? 'border-dk-border text-dk-text-secondary' : 'border-cream-dark text-charcoal-muted'
                      }`}>{s}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </motion.div>
        )}

        {/* ===== Settings ===== */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          className={sectionCls} id="settings-section">
          <h2 className="font-display font-bold text-base mb-4">Preferences</h2>

          {/* Theme toggle */}
          {/* Install as an app (Android: Chrome's prompt; iPhone: Safari steps) */}
          <InstallApp dark={dark} />

          <div className={`h-px my-3 ${dark ? 'bg-dk-border' : 'bg-cream-dark'}`} />

          <SettingRow dark={dark} label="Appearance" description={dark ? 'Dark mode is active' : 'Light mode is active'}
            icon={dark ? <Moon size={18} /> : <Sun size={18} />}
            action={
              <button onClick={toggleTheme} role="switch" aria-checked={dark} aria-label="Dark mode"
                className={`tap-target relative w-12 h-7 rounded-full transition-colors ${dark ? 'bg-emerald-500' : 'bg-cream-medium'}`}
                id="theme-toggle-btn">
                <motion.div layout
                  className="absolute top-0.5 w-6 h-6 rounded-full bg-white shadow-sm"
                  style={{ left: dark ? 'calc(100% - 26px)' : '2px' }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
              </button>
            } />

          <div className={`h-px my-3 ${dark ? 'bg-dk-border' : 'bg-cream-dark'}`} />

          {/* Notifications */}
          <SettingRow dark={dark} label="Notifications" description={notifications ? 'Receive referral alerts' : 'Notifications paused'}
            icon={notifications ? <Bell size={18} /> : <BellOff size={18} />}
            action={
              <button onClick={async () => {
                const newState = !notifications;
                if (newState) {
                  // Request browser permission
                  if (!("Notification" in window)) {
                    notify("This browser doesn't support notifications.", 'error');
                  } else if (Notification.permission === "granted") {
                    setNotifications(true);
                    localStorage.setItem('bl-notif-enabled', 'true');
                  } else if (Notification.permission !== "denied") {
                    const permission = await Notification.requestPermission();
                    if (permission === "granted") {
                      setNotifications(true);
                      localStorage.setItem('bl-notif-enabled', 'true');
                      new Notification("Notifications Enabled!", {
                        body: "You'll now receive alerts for new internal job referrals.",
                        icon: "/favicon.ico"
                      });
                    }
                  } else {
                    notify('Notifications are blocked. Allow them in your browser settings.', 'error');
                  }
                } else {
                  setNotifications(false);
                  localStorage.setItem('bl-notif-enabled', 'false');
                }
              }}
                role="switch" aria-checked={!!notifications} aria-label="Notifications"
                className={`tap-target relative w-12 h-7 rounded-full transition-colors ${notifications ? (dark ? 'bg-emerald-500' : 'bg-forest') : dark ? 'bg-dk-border' : 'bg-cream-medium'}`}
                id="notif-toggle-btn">
                <motion.div layout
                  className="absolute top-0.5 w-6 h-6 rounded-full bg-white shadow-sm"
                  style={{ left: notifications ? 'calc(100% - 26px)' : '2px' }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
              </button>
            } />

          {!isAdmin && user?.membershipExpiry && (
            <SettingRow dark={dark} label="Membership"
              description={`Active until ${new Date(user.membershipExpiry).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}${user?.canRenew ? ' · renew now' : ''}`}
              icon={<Crown size={18} />}
              action={
                <Link href="/membership" id="profile-membership" aria-label="Membership"
                  className={`p-2 rounded-lg ${dark ? 'hover:bg-dk-surface-2 text-dk-text-muted' : 'hover:bg-cream-dark/40 text-charcoal-muted'}`}>
                  <ChevronRight size={18} />
                </Link>
              } />
          )}
          {!isAdmin && (
            <SettingRow dark={dark} label="Contact us" description="Questions or problems? Message the BuddyLift team"
              icon={<HelpCircle size={18} />}
              action={
                <button onClick={() => setContactOpen(true)} id="profile-contact-us" aria-label="Contact us"
                  className={`p-2 rounded-lg ${dark ? 'hover:bg-dk-surface-2 text-dk-text-muted' : 'hover:bg-cream-dark/40 text-charcoal-muted'}`}>
                  <ChevronRight size={18} />
                </button>
              } />
          )}
          {!isAdmin && (
            <SettingRow dark={dark} label="Send feedback" description="Ideas or bugs? Tell us what to improve"
              icon={<MessageSquare size={18} />}
              action={
                <button onClick={() => setFeedbackOpen(true)} id="profile-feedback" aria-label="Send feedback"
                  className={`p-2 rounded-lg ${dark ? 'hover:bg-dk-surface-2 text-dk-text-muted' : 'hover:bg-cream-dark/40 text-charcoal-muted'}`}>
                  <ChevronRight size={18} />
                </button>
              } />
          )}
          <ContactModal isOpen={contactOpen} onClose={() => setContactOpen(false)} user={user} />
          <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

          <div className={`h-px my-3 ${dark ? 'bg-dk-border' : 'bg-cream-dark'}`} />

          {/* Logout */}
          <button onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-3 mt-2 rounded-xl bg-rose/10 text-rose font-medium hover:bg-rose/20 transition-colors"
            id="mobile-logout-btn">
            <LogOut size={16} /> Logout
          </button>
        </motion.div>

      </div>
      </div>


      <Portal>
      <AnimatePresence>
        {avatarModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onClick={() => setAvatarModalOpen(false)}
            id="avatar-modal-overlay"
          >
            <div className="absolute inset-0 bg-overlay" />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className={`relative z-10 w-full max-w-md rounded-[24px] overflow-hidden ${
                dark ? 'bg-dk-surface' : 'bg-white'
              } shadow-[var(--shadow-modal)]`}
              id="avatar-modal"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between p-5 pb-3">
                <h2 className="font-display font-bold text-lg">Choose Avatar</h2>
                <button onClick={() => setAvatarModalOpen(false)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    dark ? 'hover:bg-dk-surface-2' : 'hover:bg-cream-dark/40'
                  }`}>
                  <X size={18} />
                </button>
              </div>

              {/* Avatar Grid */}
              <div className="px-5 pb-5">
                <p className={`text-[13px] mb-4 ${mutedCls}`}>Pick a preset avatar or upload your own photo.</p>
                <div className="grid grid-cols-4 gap-3">
                  {presetAvatars.map((avatarUrl, i) => {
                    const isSelected = user.avatar === avatarUrl;
                    return (
                      <motion.button
                        key={i}
                        whileHover={{ scale: 1.08 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleAvatarSelect(avatarUrl)}
                        className={`relative aspect-square rounded-full overflow-hidden border-3 transition ${
                          isSelected
                            ? 'border-forest ring-4 ring-forest/20'
                            : dark ? 'border-dk-border hover:border-forest/40' : 'border-cream-dark hover:border-forest/40'
                        }`}
                      >
                        <img src={avatarUrl} alt={`Avatar ${i + 1}`}
                          className={`w-full h-full object-cover ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark'}`} />
                        {isSelected && (
                          <div className="absolute inset-0 bg-forest/20 flex items-center justify-center">
                            <Check size={20} className="text-white drop-shadow" />
                          </div>
                        )}
                      </motion.button>
                    );
                  })}

                  {/* Custom upload button */}
                  <motion.button
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`aspect-square rounded-full border-3 border-dashed flex items-center justify-center transition-colors ${
                      dark ? 'border-dk-border hover:border-forest/40 text-dk-text-muted' : 'border-cream-medium hover:border-forest/40 text-charcoal-muted'
                    }`}
                    id="avatar-custom-upload-btn"
                  >
                    <Plus size={24} />
                  </motion.button>
                </div>
              </div>

              <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
                onChange={handleAvatarFileChange} id="avatar-file-input" />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </Portal>
      <Portal>
      <AnimatePresence>
        {editModalOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onClick={() => setEditModalOpen(false)}>
            <div className="absolute inset-0 bg-overlay" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={e => e.stopPropagation()}
              className={`relative z-10 w-full max-w-md rounded-[28px] overflow-hidden ${dark ? 'bg-dk-surface border border-dk-border' : 'bg-white shadow-2xl'}`}>
              
              <div className="p-6 pb-2 flex items-center justify-between">
                <h2 className="font-display font-bold text-xl">Edit Profile</h2>
                <button onClick={() => setEditModalOpen(false)} className={`p-2 rounded-full transition-colors ${dark ? 'hover:bg-dk-surface-2' : 'hover:bg-cream'}`}><X size={20} /></button>
              </div>

              <form onSubmit={handleUpdateProfile} className="p-6 space-y-4">
                <div className="space-y-4">
                  <div className="relative">
                    <label className={`block text-[11px] font-bold uppercase mb-1.5 ml-1 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Email Address</label>
                    <input type="email" value={user.email} readOnly onClick={() => { setEmailToast(true); setTimeout(() => setEmailToast(false), 2000); }}
                      className={`w-full h-12 px-4 rounded-xl border text-sm transition cursor-not-allowed opacity-60 outline-none ${
                        dark ? 'bg-dk-surface-2 border-dk-border text-dk-text-muted' : 'bg-cream border-cream-dark text-charcoal-muted'
                      }`} />
                    <AnimatePresence>
                      {emailToast && (
                        <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                          className={`absolute right-3 top-[36px] text-[10px] font-bold px-2 py-1 rounded shadow-sm ${dark ? 'bg-rose/20 text-rose' : 'bg-rose/10 text-rose'}`}>
                          Cannot Edit Email
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <div>
                    <label className={`block text-[11px] font-bold uppercase mb-1.5 ml-1 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Full Name</label>
                    <input type="text" value={editFormData.fullName} onChange={e => setEditFormData({...editFormData, fullName: e.target.value})}
                      className={`w-full h-12 px-4 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/20 transition ${
                        dark ? 'bg-dk-surface-2 border-dk-border text-dk-text' : 'bg-cream/20 border-cream-dark text-charcoal'
                      }`} placeholder="Enter your full name" required />
                  </div>
                  {/* Job details: members only (admins don't apply for or post jobs) */}
                  {!isAdmin && (<>
                  <div>
                    <label className={`block text-[11px] font-bold uppercase mb-1.5 ml-1 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Designation</label>
                    <input type="text" value={editFormData.designation} onChange={e => setEditFormData({...editFormData, designation: e.target.value})}
                      className={`w-full h-12 px-4 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/20 transition ${
                        dark ? 'bg-dk-surface-2 border-dk-border text-dk-text' : 'bg-cream/20 border-cream-dark text-charcoal'
                      }`} placeholder="e.g. Senior Software Engineer" required />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className={`block text-[11px] font-bold uppercase mb-1.5 ml-1 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Company</label>
                      <input type="text" value={editFormData.company} onChange={e => setEditFormData({...editFormData, company: e.target.value})}
                        className={`w-full h-12 px-4 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/20 transition ${
                          dark ? 'bg-dk-surface-2 border-dk-border text-dk-text' : 'bg-cream/20 border-cream-dark text-charcoal'
                        }`} placeholder="e.g. Google" required />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-bold uppercase mb-1.5 ml-1 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Location</label>
                      <input type="text" value={editFormData.location} onChange={e => setEditFormData({...editFormData, location: e.target.value})}
                        className={`w-full h-12 px-4 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/20 transition ${
                          dark ? 'bg-dk-surface-2 border-dk-border text-dk-text' : 'bg-cream/20 border-cream-dark text-charcoal'
                        }`} placeholder="e.g. Hyderabad" required />
                    </div>
                  </div>
                  </>)}
                </div>

                <div className="pt-4 flex gap-3">
                  <button type="button" onClick={() => setEditModalOpen(false)}
                    className={`flex-1 py-3 rounded-xl text-sm font-semibold border transition ${
                      dark ? 'border-dk-border text-dk-text-secondary hover:bg-dk-surface-2' : 'border-cream-dark text-charcoal-muted hover:bg-cream'
                    }`}>Cancel</button>
                  <button type="submit" disabled={updateLoading}
                    className="flex-1 py-3 rounded-xl gradient-forest text-white text-sm font-semibold hover:shadow-lg transition shadow-md disabled:opacity-50">
                    {updateLoading ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </Portal>
    </>
  );
}

function Stat({ value, label, dark }) {
  return (
    <div className="text-center">
      <p className={`font-display font-bold text-lg ${dark ? 'text-sage' : 'text-forest'}`}>{value}</p>
      <p className={`text-[11px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>{label}</p>
    </div>
  );
}

function SettingRow({ dark, label, description, icon, action }) {
  return (
    <div className="flex items-center gap-3 py-1">
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
        dark ? 'bg-dk-surface-2 text-dk-text-secondary' : 'bg-cream-dark/60 text-charcoal-muted'
      }`}>{icon}</div>
      <div className="flex-1">
        <p className="text-[14px] font-medium">{label}</p>
        <p className={`text-[12px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>{description}</p>
      </div>
      {action}
    </div>
  );
}
