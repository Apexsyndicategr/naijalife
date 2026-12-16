import React, { useState, useEffect, useCallback } from 'react';
import {
  GraduationCap,
  Building2,
  BookOpen,
  Clock,
  CheckCircle2,
  Award,
  Plus,
  Settings,
  Users,
  TrendingUp,
  MapPin,
  Lock,
  Loader2,
  ArrowUpRight,
} from 'lucide-react';
import { auth } from '../firebase';
import { UserProfile } from '../types/game';
import { formatNaira, formatCadFromCents } from '../utils/formatNaira';
import {
  SHARED_SCHOOL_COURSE_CATALOG,
  SHARED_SCHOOL_TYPES,
} from '../data/sharedEcosystemCatalogs';
import {
  safeFetchApiJson,
  staticAddSchoolCourse,
  staticCompleteSchoolLesson,
  staticEnrollSchoolCourse,
  staticEstablishSchool,
  staticGetSchoolsState,
  staticSubmitSchoolExam,
  staticUpdateSchoolAdmission,
  staticUpdateSchoolTuition,
  staticUpgradeSchool,
} from '../utils/staticApiFallback';
import {
  fetchWorldSchoolsFromFirestore,
  isRealCitizenEntity,
  mergeRealWorldEntities,
  syncWorldSchoolToFirestore,
} from '../services/worldEntitiesService';

interface MySchoolPhoneAppProps {
  userProfile: UserProfile | null;
  currentStateId: string;
  currentStateName: string;
  onUpdateUserProfile: (next: UserProfile) => void;
  onShowToast: (msg: string) => void;
  onFlyToLocation?: (x: number, y: number, name: string) => void;
  triggerSound?: (type: 'coin' | 'alert' | 'stamp' | 'success') => void;
}

export const MySchoolPhoneApp: React.FC<MySchoolPhoneAppProps> = ({
  userProfile,
  currentStateId,
  currentStateName,
  onUpdateUserProfile,
  onShowToast,
  onFlyToLocation,
  triggerSound,
}) => {
  const isCanada = currentStateId === 'canada' || userProfile?.currentCountry === 'Canada';
  const defaultCurrency: 'NGN' | 'CAD' = isCanada ? 'CAD' : 'NGN';

  const [tab, setTab] = useState<'browse' | 'study' | 'owner'>('browse');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [schoolTypes, setSchoolTypes] = useState<any[]>(SHARED_SCHOOL_TYPES);
  const [courseCatalog, setCourseCatalog] = useState<any[]>(SHARED_SCHOOL_COURSE_CATALOG);
  const [schools, setSchools] = useState<any[]>([]);
  const [myEnrollments, setMyEnrollments] = useState<any[]>([]);

  // Search / selected school
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null);
  const [selectedOwnerSchoolId, setSelectedOwnerSchoolId] = useState<string | null>(null);

  // Establish school form
  const [newName, setNewName] = useState('');
  const [newMotto, setNewMotto] = useState('Knowledge, Character & Impact');
  const [newTypeId, setNewTypeId] = useState('private_academy');
  const [newColor, setNewColor] = useState('#059669');
  const [newX, setNewX] = useState(42);
  const [newY, setNewY] = useState(38);
  const [payCurrency, setPayCurrency] = useState<'NGN' | 'CAD'>(defaultCurrency);

  // Owner edit states
  const [addCourseId, setAddCourseId] = useState('bus_admin');
  const [customTuitionInput, setCustomTuitionInput] = useState('');
  const [editTuitionMap, setEditTuitionMap] = useState<Record<string, string>>({});
  const [minLevelInput, setMinLevelInput] = useState(1);
  const [openEnrollInput, setOpenEnrollInput] = useState(true);
  const [admissionNoteInput, setAdmissionNoteInput] = useState('');

  // Active Study session
  const [activeEnrollmentKey, setActiveEnrollmentKey] = useState<string | null>(null);
  const [assignmentText, setAssignmentText] = useState('');
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});

  const getToken = async () => {
    const t = await auth.currentUser?.getIdToken().catch(() => null);
    return t || '';
  };

  const syncProfileWalletFromAccount = (acc: any, extraDoc?: any) => {
    if (!userProfile) return;
    const nextDocs = Array.isArray(userProfile.ownedDocuments) ? [...userProfile.ownedDocuments] : [];
    if (extraDoc && !nextDocs.some((d) => d.id === extraDoc.id)) {
      nextDocs.unshift(extraDoc);
    }
    if (acc) {
      onUpdateUserProfile({
        ...userProfile,
        ngnKobo: acc.ngnKobo ?? userProfile.ngnKobo,
        cadCents: acc.cadCents ?? userProfile.cadCents,
        bankNaira: typeof acc.ngnMajor === 'number' ? acc.ngnMajor : userProfile.bankNaira,
        bankCAD: typeof acc.cadMajor === 'number' ? acc.cadMajor : userProfile.bankCAD,
        receipts: Array.isArray(acc.receipts) ? acc.receipts : userProfile.receipts,
        ownedDocuments: nextDocs,
      });
    } else if (extraDoc) {
      onUpdateUserProfile({ ...userProfile, ownedDocuments: nextDocs });
    }
  };

  const fetchSchoolState = useCallback(async () => {
    try {
      const token = await getToken();
      const [res, fsSchools] = await Promise.all([
        safeFetchApiJson('/api/schools/state', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
        fetchWorldSchoolsFromFirestore(),
      ]);
      const fb = staticGetSchoolsState(userProfile);
      const apiSchools = res.apiAvailable && res.ok && res.data?.success ? res.data.schools : null;
      const mergedSchools = mergeRealWorldEntities([apiSchools, fb.schools, fsSchools]);
      const uid = userProfile?.uid;
      const mergedEnrollments = uid
        ? mergedSchools.flatMap((s: any) =>
            (s.enrollments || [])
              .filter(
                (e: any) =>
                  e.studentUid === uid ||
                  (userProfile?.username && e.studentUsername === userProfile.username)
              )
              .map((e: any) => ({ ...e, schoolName: s.name }))
          )
        : [];

      if (res.apiAvailable && res.ok && res.data?.success) {
        setSchoolTypes(res.data.schoolTypes || SHARED_SCHOOL_TYPES);
        setCourseCatalog(res.data.courseCatalog || SHARED_SCHOOL_COURSE_CATALOG);
      } else {
        setSchoolTypes(fb.schoolTypes);
        setCourseCatalog(fb.courseCatalog);
      }
      setSchools(mergedSchools);
      setMyEnrollments(mergedEnrollments);
      const mine = mergedSchools.filter((s: any) => Boolean(uid) && s.ownerUid === uid);
      if (mine.length > 0 && !selectedOwnerSchoolId) {
        setSelectedOwnerSchoolId(mine[0].id);
      }
    } catch {
      const fb = staticGetSchoolsState(userProfile);
      const realSchools = mergeRealWorldEntities([fb.schools]);
      setSchoolTypes(fb.schoolTypes);
      setCourseCatalog(fb.courseCatalog);
      setSchools(realSchools);
      setMyEnrollments(fb.myEnrollments);
    } finally {
      setLoading(false);
    }
  }, [userProfile, selectedOwnerSchoolId]);

  useEffect(() => {
    fetchSchoolState();
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    const poll = setInterval(fetchSchoolState, 8000);
    return () => {
      clearInterval(timer);
      clearInterval(poll);
    };
  }, [fetchSchoolState]);

  const myOwnedSchools = schools.filter((s) => Boolean(userProfile?.uid) && s.ownerUid === userProfile?.uid && isRealCitizenEntity(s));
  const activeOwnerSchool =
    myOwnedSchools.find((s) => s.id === selectedOwnerSchoolId) || myOwnedSchools[0] || null;

  useEffect(() => {
    if (activeOwnerSchool) {
      setMinLevelInput(activeOwnerSchool.admissionRules?.minCodingLevel || 1);
      setOpenEnrollInput(Boolean(activeOwnerSchool.admissionRules?.openEnrollment ?? true));
      setAdmissionNoteInput(activeOwnerSchool.admissionRules?.admissionNote || '');
    }
  }, [activeOwnerSchool?.id]);

  const formatCountdown = (completesAt: number) => {
    const rem = Math.max(0, Math.ceil((completesAt - nowMs) / 1000));
    const mins = Math.floor(rem / 60);
    const secs = rem % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleEstablishSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyKey) return;
    const cleanName = newName.trim();
    if (cleanName.length < 3) {
      onShowToast('Enter a school name (at least 3 characters).');
      return;
    }
    setBusyKey('establish');
    try {
      const token = await getToken();
      const res = await safeFetchApiJson('/api/schools/establish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: cleanName,
          motto: newMotto,
          schoolTypeId: newTypeId,
          brandColor: newColor,
          stateId: currentStateId,
          x: newX,
          y: newY,
          currency: payCurrency,
          requestId: `SCH_EST_${Date.now()}`,
          profileHint: userProfile,
        }),
      });
      let data = res.data;
      if (res.apiAvailable) {
        if (!res.ok || !data?.success) {
          onShowToast(data?.error || 'Could not establish school.');
          triggerSound?.('alert');
          return;
        }
      } else {
        data = staticEstablishSchool(userProfile, {
          name: cleanName,
          motto: newMotto,
          schoolTypeId: newTypeId,
          brandColor: newColor,
          stateId: currentStateId,
          x: newX,
          y: newY,
          currency: payCurrency,
        });
        if (!data.success) {
          onShowToast(data.error || 'Could not establish school.');
          triggerSound?.('alert');
          return;
        }
      }
      syncProfileWalletFromAccount(data.account, data.licenseDocument);
      setNewName('');
      setSelectedOwnerSchoolId(data.school.id);
      await syncWorldSchoolToFirestore(data.school).catch(() => {});
      await fetchSchoolState();
      onShowToast(`${data.school.name} charter approved! Campus construction has begun.`);
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error establishing school.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddCourse = async () => {
    if (!activeOwnerSchool || busyKey) return;
    setBusyKey('add_course');
    try {
      const token = await getToken();
      const tuitionVal = Number(customTuitionInput);
      const res = await safeFetchApiJson('/api/schools/courses/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          schoolId: activeOwnerSchool.id,
          courseId: addCourseId,
          currency: payCurrency,
          tuitionNGN: payCurrency === 'NGN' && tuitionVal > 0 ? tuitionVal : undefined,
          tuitionCAD: payCurrency === 'CAD' && tuitionVal > 0 ? tuitionVal : undefined,
          requestId: `SCH_CRS_${Date.now()}`,
          profileHint: userProfile,
        }),
      });
      let data = res.data;
      if (res.apiAvailable) {
        if (!res.ok || !data?.success) {
          onShowToast(data?.error || 'Failed adding department.');
          triggerSound?.('alert');
          return;
        }
      } else {
        data = staticAddSchoolCourse(userProfile, {
          schoolId: activeOwnerSchool.id,
          courseId: addCourseId,
          currency: payCurrency,
          tuitionNGN: payCurrency === 'NGN' && tuitionVal > 0 ? tuitionVal : undefined,
          tuitionCAD: payCurrency === 'CAD' && tuitionVal > 0 ? tuitionVal : undefined,
          externalSchool: activeOwnerSchool,
        });
        if (!data.success) {
          onShowToast(data.error || 'Failed adding department.');
          triggerSound?.('alert');
          return;
        }
      }
      syncProfileWalletFromAccount(data.account);
      setCustomTuitionInput('');
      if (data.school) {
        await syncWorldSchoolToFirestore(data.school).catch(() => {});
      }
      await fetchSchoolState();
      onShowToast('Department accredited and added to school prospectus!');
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error adding course.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateTuition = async (courseId: string) => {
    if (!activeOwnerSchool || busyKey) return;
    const raw = Number(editTuitionMap[courseId]);
    if (!Number.isFinite(raw) || raw <= 0) {
      onShowToast('Enter a valid positive tuition fee.');
      return;
    }
    setBusyKey(`tuit_${courseId}`);
    try {
      const token = await getToken();
      const res = await safeFetchApiJson('/api/schools/courses/tuition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          schoolId: activeOwnerSchool.id,
          courseId,
          ...(payCurrency === 'CAD' ? { tuitionCAD: raw } : { tuitionNGN: raw }),
        }),
      });
      let updatedSchool = res.data?.school;
      if (res.apiAvailable) {
        if (!res.ok) {
          onShowToast(res.data?.error || 'Could not update tuition.');
          return;
        }
      } else {
        const stOut = staticUpdateSchoolTuition({
          schoolId: activeOwnerSchool.id,
          courseId,
          ...(payCurrency === 'CAD' ? { tuitionCAD: raw } : { tuitionNGN: raw }),
          externalSchool: activeOwnerSchool,
        });
        updatedSchool = stOut.school;
      }
      if (updatedSchool) {
        await syncWorldSchoolToFirestore(updatedSchool).catch(() => {});
      }
      await fetchSchoolState();
      onShowToast('Tuition schedule updated.');
      triggerSound?.('stamp');
    } catch {
      onShowToast('Network error updating tuition.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpgradeCampus = async () => {
    if (!activeOwnerSchool || busyKey) return;
    setBusyKey('upgrade');
    try {
      const token = await getToken();
      const res = await safeFetchApiJson('/api/schools/upgrade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          schoolId: activeOwnerSchool.id,
          currency: payCurrency,
          requestId: `SCH_UPG_${Date.now()}`,
          profileHint: userProfile,
        }),
      });
      let data = res.data;
      if (res.apiAvailable) {
        if (!res.ok) {
          onShowToast(data?.error || 'Upgrade failed.');
          triggerSound?.('alert');
          return;
        }
      } else {
        data = staticUpgradeSchool(userProfile, {
          schoolId: activeOwnerSchool.id,
          currency: payCurrency,
          externalSchool: activeOwnerSchool,
        });
        if (!data.success) {
          onShowToast(data.error || 'Upgrade failed.');
          triggerSound?.('alert');
          return;
        }
      }
      syncProfileWalletFromAccount(data.account);
      if (data.school) {
        await syncWorldSchoolToFirestore(data.school).catch(() => {});
      }
      await fetchSchoolState();
      onShowToast(`Campus upgraded to Tier ${data.school.facilityLevel}!`);
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error upgrading campus.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveAdmissionRules = async () => {
    if (!activeOwnerSchool || busyKey) return;
    setBusyKey('rules');
    try {
      const token = await getToken();
      const res = await safeFetchApiJson('/api/schools/admission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          schoolId: activeOwnerSchool.id,
          openEnrollment: openEnrollInput,
          minCodingLevel: minLevelInput,
          admissionNote: admissionNoteInput,
        }),
      });
      let updatedSchool = res.data?.school;
      if (res.apiAvailable) {
        if (!res.ok) {
          onShowToast(res.data?.error || 'Failed updating rules.');
          return;
        }
      } else {
        const admOut = staticUpdateSchoolAdmission({
          schoolId: activeOwnerSchool.id,
          openEnrollment: openEnrollInput,
          minCodingLevel: minLevelInput,
          admissionNote: admissionNoteInput,
          externalSchool: activeOwnerSchool,
        });
        updatedSchool = admOut.school;
      }
      if (updatedSchool) {
        await syncWorldSchoolToFirestore(updatedSchool).catch(() => {});
      }
      await fetchSchoolState();
      onShowToast('Admission criteria updated.');
    } catch {
      onShowToast('Network error updating admission criteria.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleEnroll = async (schoolId: string, courseId: string) => {
    if (busyKey) return;
    setBusyKey(`enr_${schoolId}_${courseId}`);
    try {
      const targetSchool = schools.find((s) => s.id === schoolId);
      const token = await getToken();
      const res = await safeFetchApiJson('/api/schools/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          schoolId,
          courseId,
          currency: payCurrency,
          codingLevel: userProfile?.codingLevel || 1,
          requestId: `SCH_ENR_${Date.now()}`,
          profileHint: userProfile,
        }),
      });
      let data = res.data;
      if (res.apiAvailable) {
        if (!res.ok || !data?.success) {
          onShowToast(data?.error || 'Enrollment could not be completed.');
          triggerSound?.('alert');
          return;
        }
      } else {
        data = staticEnrollSchoolCourse(userProfile, {
          schoolId,
          courseId,
          currency: payCurrency,
          codingLevel: userProfile?.codingLevel || 1,
          externalSchool: targetSchool,
        });
        if (!data.success) {
          onShowToast(data.error || 'Enrollment could not be completed.');
          triggerSound?.('alert');
          return;
        }
      }
      syncProfileWalletFromAccount(data.account);
      if (data.school) {
        await syncWorldSchoolToFirestore(data.school).catch(() => {});
      }
      await fetchSchoolState();
      setTab('study');
      onShowToast(`Enrolled in ${data.enrollment.courseTitle}! Open Study Portal to earn your certificate.`);
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error enrolling.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReadLesson = async (schoolId: string, courseId: string, lessonIndex: number) => {
    try {
      const targetSchool = schools.find((s) => s.id === schoolId);
      const token = await getToken();
      const res = await safeFetchApiJson('/api/schools/lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ schoolId, courseId, lessonIndex }),
      });
      if (res.apiAvailable) {
        if (res.ok) {
          if (targetSchool && res.data?.enrollment) {
            const patched = {
              ...targetSchool,
              enrollments: (targetSchool.enrollments || []).map((e: any) =>
                e.enrollmentId === res.data.enrollment.enrollmentId ? res.data.enrollment : e
              ),
            };
            await syncWorldSchoolToFirestore(patched).catch(() => {});
          }
          await fetchSchoolState();
          onShowToast(`Lesson ${lessonIndex + 1} completed!`);
        } else {
          onShowToast(res.data?.error || 'Could not record lesson completion.');
        }
      } else {
        const stOut = staticCompleteSchoolLesson(userProfile, {
          schoolId,
          courseId,
          lessonIndex,
          externalSchool: targetSchool,
        });
        if (stOut.school) {
          await syncWorldSchoolToFirestore(stOut.school).catch(() => {});
        }
        await fetchSchoolState();
        onShowToast(`Lesson ${lessonIndex + 1} completed!`);
      }
    } catch {
      onShowToast('Network error saving lesson progress.');
    }
  };

  const handleSubmitExam = async (schoolId: string, courseId: string, totalQuestions: number) => {
    if (busyKey) return;
    const answers = Array.from({ length: totalQuestions }, (_, i) => examAnswers[i] ?? -1);
    if (answers.some((a) => a < 0)) {
      onShowToast('Answer every exam question before submitting.');
      return;
    }
    setBusyKey('exam');
    try {
      const targetSchool = schools.find((s) => s.id === schoolId);
      const token = await getToken();
      const res = await safeFetchApiJson('/api/schools/exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          schoolId,
          courseId,
          assignmentSummary: assignmentText,
          answers,
        }),
      });
      let data = res.data;
      if (res.apiAvailable) {
        if (!res.ok) {
          onShowToast(data?.error || 'Submission failed.');
          return;
        }
      } else {
        data = staticSubmitSchoolExam(userProfile, {
          schoolId,
          courseId,
          assignmentSummary: assignmentText,
          answers,
          externalSchool: targetSchool,
        });
        if (!data.success) {
          onShowToast(data.error || 'Submission failed.');
          return;
        }
      }
      if (data.certificateDocument) {
        syncProfileWalletFromAccount(null, data.certificateDocument);
      }
      if (data.school) {
        await syncWorldSchoolToFirestore(data.school).catch(() => {});
      } else if (targetSchool && data.enrollment) {
        const patched = {
          ...targetSchool,
          enrollments: (targetSchool.enrollments || []).map((e: any) =>
            e.enrollmentId === data.enrollment.enrollmentId ? data.enrollment : e
          ),
        };
        await syncWorldSchoolToFirestore(patched).catch(() => {});
      }
      await fetchSchoolState();
      if (data.passed) {
        onShowToast(`Passed with ${data.score}% (${data.grade})! Certificate added to Documents.`);
        triggerSound?.('coin');
      } else {
        onShowToast(`Scored ${data.score}%. Need 60%+ to graduate — review lessons & retry!`);
        triggerSound?.('alert');
      }
    } catch {
      onShowToast('Network error submitting exam.');
    } finally {
      setBusyKey(null);
    }
  };

  const selectedSchoolType = schoolTypes.find((t) => t.id === newTypeId) || schoolTypes[0];
  const filteredSchools = schools.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.stateId.toLowerCase().includes(q) ||
      s.schoolTypeName.toLowerCase().includes(q) ||
      s.courses?.some((c: any) => c.title.toLowerCase().includes(q))
    );
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2 text-zinc-400 text-xs">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
        <span>Loading Ministry of Education Registry...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Wallet & Currency Header */}
      <div className="bg-zinc-950/90 border border-emerald-500/30 rounded-2xl p-3 flex items-center justify-between gap-2">
        <div>
          <span className="text-[10px] font-mono uppercase text-zinc-400 block">Academic Wallet</span>
          <span className="text-sm font-black font-mono tabular-nums text-emerald-400">
            {payCurrency === 'CAD'
              ? formatCadFromCents(userProfile?.cadCents, userProfile?.bankCAD || 0)
              : formatNaira(userProfile?.bankNaira || 0)}
          </span>
        </div>
        <div className="flex bg-zinc-900 rounded-xl p-0.5 border border-zinc-800 text-[10px] font-bold">
          {(['NGN', 'CAD'] as const).map((cur) => (
            <button
              key={cur}
              type="button"
              onClick={() => setPayCurrency(cur)}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                payCurrency === cur ? 'bg-emerald-500 text-zinc-950 font-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {cur}
            </button>
          ))}
        </div>
      </div>

      {/* Main Navigation */}
      <div className="grid grid-cols-3 gap-1 bg-zinc-950 p-1 rounded-2xl border border-zinc-800 text-[11px] font-bold">
        {[
          { id: 'browse' as const, label: 'Campuses' },
          { id: 'study' as const, label: `Study (${myEnrollments.length})` },
          { id: 'owner' as const, label: `My School (${myOwnedSchools.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[38px] rounded-xl cursor-pointer transition-colors ${
              tab === item.id ? 'bg-emerald-500 text-zinc-950 font-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DISCOVER & ENROLL */}
      {tab === 'browse' && (
        <div className="space-y-3">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search schools, states, or courses..."
            className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white placeholder-zinc-500"
          />

          {filteredSchools.length === 0 ? (
            <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-6 text-center space-y-2">
              <GraduationCap className="w-8 h-8 text-emerald-400 mx-auto" />
              <p className="text-xs font-bold text-white">No citizen-established schools yet.</p>
              <p className="text-[11px] text-zinc-400">
                Only real citizen-founded campuses appear across all servers. Switch to{' '}
                <strong className="text-emerald-300">My School</strong> to charter the first academy or university!
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredSchools.map((sch) => {
                const isBuilding = sch.status === 'UNDER_CONSTRUCTION' && sch.completesAt > nowMs;
                const isExpanded = selectedSchoolId === sch.id;
                return (
                  <div key={sch.id} className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: sch.brandColor || '#059669' }}
                          />
                          <h4 className="text-xs font-black text-white">{sch.name}</h4>
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-0.5">
                          {sch.schoolTypeName} · {sch.stateId.toUpperCase()} · Owner @{sch.ownerUsername}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                          isBuilding
                            ? 'bg-amber-950/70 text-amber-300 border border-amber-500/30'
                            : 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {isBuilding ? `Builds in ${formatCountdown(sch.completesAt)}` : `Tier ${sch.facilityLevel} Active`}
                      </span>
                    </div>

                    <p className="text-[11px] text-zinc-300 italic">&ldquo;{sch.motto}&rdquo;</p>

                    <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-1 border-t border-zinc-800/80">
                      <span>
                        {sch.courses?.length || 0} Programs · {sch.enrollments?.length || 0}/{sch.maxStudents} Students
                      </span>
                      <div className="flex items-center gap-1.5">
                        {onFlyToLocation && (
                          <button
                            type="button"
                            onClick={() => onFlyToLocation(sch.x, sch.y, sch.name)}
                            className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <MapPin className="w-3 h-3 text-emerald-400" />
                            <span>Locate</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedSchoolId(isExpanded ? null : sch.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold cursor-pointer"
                        >
                          {isExpanded ? 'Hide Courses' : 'View Courses'}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="space-y-2 pt-2 border-t border-zinc-800">
                        <p className="text-[10px] text-zinc-400">{sch.admissionRules?.admissionNote}</p>
                        {(sch.courses || []).map((crs: any) => {
                          const enrolled = myEnrollments.some(
                            (e) => e.schoolId === sch.id && e.courseId === crs.courseId
                          );
                          const tuitionLabel =
                            payCurrency === 'CAD'
                              ? `$${Number(crs.tuitionCAD).toLocaleString()} CAD`
                              : formatNaira(crs.tuitionNGN);
                          return (
                            <div
                              key={crs.courseId}
                              className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="text-xs font-bold text-white">
                                  {crs.code}: {crs.title}
                                </div>
                                <div className="text-[10px] text-emerald-400 font-mono tabular-nums">
                                  Tuition: {tuitionLabel}
                                </div>
                              </div>
                              {enrolled ? (
                                <span className="text-[10px] font-bold text-emerald-300 px-2 py-1 rounded bg-emerald-950/60">
                                  Enrolled
                                </span>
                              ) : isBuilding ? (
                                <span className="text-[10px] text-amber-300 flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> Building
                                </span>
                              ) : sch.ownerUid === userProfile?.uid ? (
                                <span className="text-[10px] text-zinc-400">Your School</span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={Boolean(busyKey)}
                                  onClick={() => handleEnroll(sch.id, crs.courseId)}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-[11px] cursor-pointer disabled:opacity-50"
                                >
                                  Enroll &amp; Pay
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STUDENT STUDY PORTAL */}
      {tab === 'study' && (
        <div className="space-y-3">
          {myEnrollments.length === 0 ? (
            <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-6 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-emerald-400 mx-auto" />
              <p className="text-xs font-bold text-white">No Active Course Enrollments</p>
              <p className="text-[11px] text-zinc-400">
                Browse campuses in the <strong className="text-emerald-300">Campuses</strong> tab and enroll to take lessons, assignments, and certification exams.
              </p>
            </div>
          ) : (
            myEnrollments.map((enr) => {
              const key = `${enr.schoolId}_${enr.courseId}`;
              const isOpen = activeEnrollmentKey === key;
              const catalog = courseCatalog.find((c) => c.id === enr.courseId);
              return (
                <div key={key} className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-white">{enr.courseTitle}</h4>
                      <p className="text-[10px] text-zinc-400">{enr.schoolName}</p>
                    </div>
                    {enr.status === 'GRADUATED' ? (
                      <span className="text-[10px] font-black text-emerald-300 bg-emerald-950/70 px-2 py-0.5 rounded flex items-center gap-1">
                        <Award className="w-3 h-3" /> {enr.grade} ({enr.examScore}%)
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-amber-300">
                        {enr.lessonsCompleted?.length || 0}/{catalog?.lessons?.length || 3} Lessons
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveEnrollmentKey(isOpen ? null : key)}
                    className="w-full min-h-[38px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-emerald-300 cursor-pointer"
                  >
                    {isOpen ? 'Close Classroom' : enr.status === 'GRADUATED' ? 'Review Curriculum & Grade' : 'Enter Classroom & Exam'}
                  </button>

                  {isOpen && catalog && (
                    <div className="space-y-3 pt-2 border-t border-zinc-800">
                      <div className="space-y-2">
                        {catalog.lessons.map((lesson: any, idx: number) => {
                          const done = enr.lessonsCompleted?.includes(idx);
                          return (
                            <div key={idx} className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-white">{lesson.title}</span>
                                {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                              </div>
                              <p className="text-[11px] text-zinc-300 leading-relaxed">{lesson.content}</p>
                              {!done && (
                                <button
                                  type="button"
                                  onClick={() => handleReadLesson(enr.schoolId, enr.courseId, idx)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold cursor-pointer"
                                >
                                  Mark Lesson Studied
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {enr.status !== 'GRADUATED' ? (
                        <div className="space-y-2.5 bg-zinc-900/70 border border-emerald-900/50 rounded-xl p-3">
                          <h5 className="text-xs font-black text-emerald-300">Coursework &amp; Certification Exam</h5>
                          <p className="text-[10px] text-zinc-300">{catalog.assignmentPrompt}</p>
                          <textarea
                            rows={2}
                            value={assignmentText}
                            onChange={(e) => setAssignmentText(e.target.value)}
                            placeholder="Write your short assignment summary (10+ characters)..."
                            className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-2 text-xs text-white"
                          />

                          {catalog.examQuestions.map((q: any, qIdx: number) => (
                            <div key={qIdx} className="space-y-1">
                              <p className="text-[11px] font-bold text-white">
                                Q{qIdx + 1}. {q.question}
                              </p>
                              <div className="grid grid-cols-1 gap-1">
                                {q.options.map((opt: string, optIdx: number) => (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    onClick={() => setExamAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                                    className={`text-left px-2.5 py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                                      examAnswers[qIdx] === optIdx
                                        ? 'bg-emerald-500/25 border-emerald-400 text-white font-bold'
                                        : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}

                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleSubmitExam(enr.schoolId, enr.courseId, catalog.examQuestions.length)}
                            className="w-full min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs cursor-pointer"
                          >
                            Submit Assignment &amp; Sit Final Exam
                          </button>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200 space-y-1">
                          <div className="font-black">Verified Graduation Certificate Issued</div>
                          <div className="text-[10px] font-mono">Serial: {enr.certificateSerial}</div>
                          <div className="text-[10px]">Check your Documents Phone App to view and download anytime.</div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: SCHOOL OWNER MANAGER & ESTABLISHMENT */}
      {tab === 'owner' && (
        <div className="space-y-4">
          {/* Active Owned Campus Console */}
          {activeOwnerSchool && (
            <div className="bg-zinc-950/90 border border-emerald-500/35 rounded-2xl p-3.5 space-y-3.5">
              {myOwnedSchools.length > 1 && (
                <select
                  value={activeOwnerSchool.id}
                  onChange={(e) => setSelectedOwnerSchoolId(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                >
                  {myOwnedSchools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.schoolTypeName})
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-black text-white">{activeOwnerSchool.name}</h4>
                  <p className="text-[10px] text-zinc-400">
                    {activeOwnerSchool.schoolTypeName} · {activeOwnerSchool.stateId.toUpperCase()} · Tier {activeOwnerSchool.facilityLevel}/5
                  </p>
                </div>
                {onFlyToLocation && (
                  <button
                    type="button"
                    onClick={() => onFlyToLocation(activeOwnerSchool.x, activeOwnerSchool.y, activeOwnerSchool.name)}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                  >
                    <MapPin className="w-3 h-3" />
                    <span>View on 3D Map</span>
                  </button>
                )}
              </div>

              {/* Construction Countdown Progress */}
              {activeOwnerSchool.status === 'UNDER_CONSTRUCTION' && activeOwnerSchool.completesAt > nowMs ? (
                <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-4 h-4 animate-pulse" />
                      3D Campus Under Construction
                    </span>
                    <span className="font-mono tabular-nums">{formatCountdown(activeOwnerSchool.completesAt)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-900 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-1000"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            4,
                            ((nowMs - activeOwnerSchool.startedAt) /
                              Math.max(1, activeOwnerSchool.completesAt - activeOwnerSchool.startedAt)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="text-[10px] text-amber-200/80">
                    Construction persists across logins &amp; reloads. Opens automatically when timer hits 00:00.
                  </p>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 flex items-center justify-between text-xs text-emerald-300">
                  <span className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Campus Active on City Map
                  </span>
                  <span className="font-mono tabular-nums text-[11px]">
                    {activeOwnerSchool.enrollments?.length || 0}/{activeOwnerSchool.maxStudents} Students
                  </span>
                </div>
              )}

              {/* Financial Summary */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                  <span className="text-[10px] text-zinc-400 block">Tuition Revenue</span>
                  <span className="font-mono tabular-nums font-black text-emerald-400">
                    {payCurrency === 'CAD'
                      ? `$${Number(activeOwnerSchool.totalRevenueCAD || 0).toLocaleString()} CAD`
                      : formatNaira(activeOwnerSchool.totalRevenueNGN || 0)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                  <span className="text-[10px] text-zinc-400 block">Capital Invested</span>
                  <span className="font-mono tabular-nums font-black text-amber-300">
                    {payCurrency === 'CAD'
                      ? `$${Number(activeOwnerSchool.totalExpensesCAD || 0).toLocaleString()} CAD`
                      : formatNaira(activeOwnerSchool.totalExpensesNGN || 0)}
                  </span>
                </div>
              </div>

              {/* Add Academic Course */}
              <div className="space-y-2 pt-2 border-t border-zinc-800">
                <h5 className="text-[11px] font-black uppercase text-zinc-300">Accredit New Course</h5>
                <div className="grid grid-cols-1 gap-2">
                  <select
                    value={addCourseId}
                    onChange={(e) => setAddCourseId(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
                  >
                    {courseCatalog.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}: {c.title} (Setup{' '}
                        {payCurrency === 'CAD' ? `$${c.setupCostCAD} CAD` : formatNaira(c.setupCostNGN)})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder={`Custom Tuition (${payCurrency}) optional`}
                      value={customTuitionInput}
                      onChange={(e) => setCustomTuitionInput(e.target.value)}
                      className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white font-mono"
                    />
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={handleAddCourse}
                      className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                </div>
              </div>

              {/* Offered Courses Tuition Editor */}
              <div className="space-y-1.5 pt-2 border-t border-zinc-800">
                <h5 className="text-[11px] font-black uppercase text-zinc-300">Tuition Pricing Control</h5>
                {(activeOwnerSchool.courses || []).map((c: any) => (
                  <div key={c.courseId} className="flex items-center gap-2 text-xs bg-zinc-900/70 p-2 rounded-xl border border-zinc-800">
                    <span className="flex-1 truncate font-bold text-white">{c.title}</span>
                    <input
                      type="number"
                      placeholder={String(payCurrency === 'CAD' ? c.tuitionCAD : c.tuitionNGN)}
                      value={editTuitionMap[c.courseId] ?? ''}
                      onChange={(e) => setEditTuitionMap((prev) => ({ ...prev, [c.courseId]: e.target.value }))}
                      className="w-24 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-[11px] text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateTuition(c.courseId)}
                      className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-emerald-300 text-[10px] font-bold cursor-pointer"
                    >
                      Set
                    </button>
                  </div>
                ))}
              </div>

              {/* Facilities Upgrade + Admissions */}
              <div className="space-y-2 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  disabled={activeOwnerSchool.facilityLevel >= 5 || Boolean(busyKey)}
                  onClick={handleUpgradeCampus}
                  className="w-full min-h-[40px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-emerald-500/40 text-xs font-bold text-emerald-300 cursor-pointer disabled:opacity-50"
                >
                  {activeOwnerSchool.facilityLevel >= 5
                    ? 'Maximum Tier 5 Campus Achieved'
                    : `Upgrade Facilities to Tier ${activeOwnerSchool.facilityLevel + 1} (${
                        payCurrency === 'CAD'
                          ? `$${(activeOwnerSchool.facilityLevel * 2500).toLocaleString()} CAD`
                          : formatNaira(activeOwnerSchool.facilityLevel * 2_400_000)
                      })`}
                </button>

                <div className="p-2.5 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-zinc-200">Public Admissions Open</span>
                    <input
                      type="checkbox"
                      checked={openEnrollInput}
                      onChange={(e) => setOpenEnrollInput(e.target.checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Min Tech/Academic Level</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={minLevelInput}
                      onChange={(e) => setMinLevelInput(Number(e.target.value))}
                      className="w-16 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveAdmissionRules}
                    className="w-full py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white cursor-pointer"
                  >
                    Save Admission Rules
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Establish a New School Form */}
          <form onSubmit={handleEstablishSchool} className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-400" />
              <h4 className="text-xs font-black uppercase text-white">Found a New School ({currentStateName})</h4>
            </div>

            <input
              type="text"
              required
              placeholder="School / University Name (e.g., Lagos Atlantic University)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
            />

            <select
              value={newTypeId}
              onChange={(e) => setNewTypeId(e.target.value)}
              className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
            >
              {schoolTypes.map((st) => {
                const total =
                  payCurrency === 'CAD'
                    ? `$${(st.startupCostCAD + st.licenseCostCAD).toLocaleString()} CAD`
                    : formatNaira(st.startupCostNGN + st.licenseCostNGN);
                return (
                  <option key={st.id} value={st.id}>
                    {st.name} · {total} total (Startup + Charter)
                  </option>
                );
              })}
            </select>

            <input
              type="text"
              placeholder="School Motto"
              value={newMotto}
              onChange={(e) => setNewMotto(e.target.value)}
              className="w-full min-h-[38px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
            />

            <div className="grid grid-cols-3 gap-2 text-[10px]">
              <div>
                <span className="text-zinc-400 block mb-1">Campus Color</span>
                <input
                  type="color"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="w-full h-9 rounded-lg bg-zinc-900 border border-zinc-700 cursor-pointer"
                />
              </div>
              <div>
                <span className="text-zinc-400 block mb-1">Map X ({newX}%)</span>
                <input
                  type="range"
                  min={18}
                  max={82}
                  value={newX}
                  onChange={(e) => setNewX(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>
              <div>
                <span className="text-zinc-400 block mb-1">Map Y ({newY}%)</span>
                <input
                  type="range"
                  min={18}
                  max={82}
                  value={newY}
                  onChange={(e) => setNewY(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>

            {selectedSchoolType && (
              <div className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Campus Construction + Ministry Charter:</span>
                  <span className="font-mono tabular-nums font-black text-emerald-400">
                    {payCurrency === 'CAD'
                      ? `$${(selectedSchoolType.startupCostCAD + selectedSchoolType.licenseCostCAD).toLocaleString()} CAD`
                      : formatNaira(selectedSchoolType.startupCostNGN + selectedSchoolType.licenseCostNGN)}
                  </span>
                </div>
                <p className="text-[10px] text-zinc-400">
                  Real 5-minute construction timer begins after payment. Appears on the 3D {currentStateName} map!
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={Boolean(busyKey)}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-zinc-950 font-black text-xs cursor-pointer disabled:opacity-50"
            >
              {busyKey === 'establish' ? 'Processing Charter & Construction...' : 'Establish School & Start 5m Build'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
