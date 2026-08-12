import { useState, useEffect, useRef } from 'react';
import Calendar from './components/Calendar';
import Dashboard from './components/Dashboard';
import TimePickerModal from './components/TimePickerModal';
import { supabase } from './lib/supabase';
import html2canvas from 'html2canvas';
import './App.css';

function App() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState(null);
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [selectedDates, setSelectedDates] = useState([]);
  const [workLogs, setWorkLogs] = useState({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const loginRequestRef = useRef(0);
  const appRef = useRef(null);

  const fetchLogMap = async () => {
    const { data, error } = await supabase.from('care_logs').select('*');
    if (!error && data) {
      const logsMap = {};
      data.forEach(item => {
        logsMap[item.date] = {
          startTime: item.start_time,
          endTime: item.end_time,
          isNoCare: item.is_no_care,
          memo: item.memo
        };
      });
      return logsMap;
    }
    return null;
  };

  useEffect(() => {
    let ignore = false;

    fetchLogMap().then(logsMap => {
      if (!ignore && logsMap) {
        setWorkLogs(logsMap);
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setIsAdmin(Boolean(data.session));
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      setIsAdmin(Boolean(session));
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setLoginOpen(false);
        setLoginPassword('');
      } else if (session) {
        setLoginOpen(false);
        setLoginPassword('');
      } else {
        setIsBulkMode(false);
        setSelectedDates([]);
        setModalOpen(false);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleAdminToggle = async () => {
    if (isAdmin) {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('로그아웃 에러:', error);
        alert('로그아웃 중 오류가 발생했습니다.');
      }
      return;
    }

    setIsAdmin(false);
    setLoginPassword('');
    setLoginOpen(true);
  };

  const resetAdminAccess = () => {
    loginRequestRef.current += 1;
    setIsAdmin(false);
    setLoginOpen(false);
    setLoginPassword('');
    setIsLoggingIn(false);
    setIsBulkMode(false);
    setSelectedDates([]);
    setSelectedDay(null);
    setModalOpen(false);
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    const requestId = loginRequestRef.current;
    setIsLoggingIn(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: loginPassword
    });

    if (requestId !== loginRequestRef.current) {
      if (!error) {
        await supabase.auth.signOut();
      }
      return;
    }

    setIsLoggingIn(false);

    if (error) {
      console.error('로그인 에러:', error);
      alert('로그인에 실패했습니다. 이메일과 비밀번호를 확인해주세요.');
      resetAdminAccess();
    }
  };

  const handlePasswordUpdate = async (event) => {
    event.preventDefault();

    if (newPassword !== confirmPassword) {
      alert('새 비밀번호가 서로 일치하지 않습니다.');
      return;
    }

    setIsUpdatingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setIsUpdatingPassword(false);

    if (error) {
      console.error('비밀번호 변경 에러:', error);
      alert(`비밀번호 변경에 실패했습니다: ${error.message}`);
      return;
    }

    setIsPasswordRecovery(false);
    setNewPassword('');
    setConfirmPassword('');
    window.history.replaceState({}, document.title, window.location.pathname);
    await supabase.auth.signOut();
    alert('비밀번호가 변경되었습니다. 새 비밀번호로 다시 로그인해주세요.');
  };

  const handleRecoveryCancel = async () => {
    setIsPasswordRecovery(false);
    setNewPassword('');
    setConfirmPassword('');
    window.history.replaceState({}, document.title, window.location.pathname);
    await supabase.auth.signOut();
  };

  const handleBulkToggle = () => {
    setIsBulkMode(prev => {
      if (prev) {
        setSelectedDates([]); // clear when turning off
      }
      return !prev;
    });
  };

  const handleDateClick = (day) => {
    if (!isAdmin) {
      alert('열람 전용 모드입니다. 달력의 일정을 추가하거나 변경할 수 없습니다.');
      return;
    }
    if (isBulkMode) {
      setSelectedDates(prev => {
        const isAlreadySelected = prev.find(d => d.formattedDate === day.formattedDate);
        if (isAlreadySelected) {
          return prev.filter(d => d.formattedDate !== day.formattedDate);
        } else {
          return [...prev, day];
        }
      });
    } else {
      setSelectedDay(day);
      setModalOpen(true);
    }
  };

  const handleSaveTime = async ({ dates, startTime, endTime, isNoCare, memo }) => {
    if (!isAdmin) {
      alert('로그인 후 저장할 수 있습니다.');
      return;
    }

    const payload = dates.map(d => ({
      date: d,
      is_no_care: isNoCare || false,
      start_time: startTime,
      end_time: endTime,
      memo: memo || ''
    }));

    const { error } = await supabase
      .from('care_logs')
      .upsert(payload, { onConflict: 'date' });
      
    if (error) {
      console.error('Supabase DB 반영 에러:', error);
      alert('데이터베이스 저장 중 오류가 발생했습니다.');
    } else {
      setWorkLogs(prev => {
        const newLogs = { ...prev };
        dates.forEach(d => {
          newLogs[d] = { startTime, endTime, isNoCare, memo };
        });
        return newLogs;
      });

      if (isBulkMode) {
        setSelectedDates([]);
        setModalOpen(false);
      }
    }
  };

  const handleDeleteTime = async (dates) => {
    if (!isAdmin) {
      alert('로그인 후 삭제할 수 있습니다.');
      return;
    }

    const { error } = await supabase.from('care_logs').delete().in('date', dates);
    if (error) {
      console.error('Supabase DB 삭제 에러:', error);
      alert('데이터베이스 삭제 중 오류가 발생했습니다.');
    } else {
      setWorkLogs(prev => {
        const newLogs = { ...prev };
        dates.forEach(d => {
          delete newLogs[d];
        });
        return newLogs;
      });

      if (isBulkMode) {
        setSelectedDates([]);
        setModalOpen(false);
      }
    }
  };

  const handleShare = async () => {
    if (!appRef.current) return;
    try {
      setIsSharing(true);
      // Ensure any sharing state updates beforehand, though it's quick
      setTimeout(async () => {
        try {
          const canvas = await html2canvas(appRef.current, {
            scale: 4, // 4x multiplier for super crisp PNG export
            useCORS: true,
            backgroundColor: '#fcefe3'
          });
          
          canvas.toBlob(async (blob) => {
            if (!blob) {
              setIsSharing(false);
              return;
            }
            const file = new File([blob], `운이의돌봄달력_${currentDate.getFullYear()}년${currentDate.getMonth()+1}월.png`, { type: 'image/png' });
            
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              try {
                await navigator.share({
                  files: [file],
                  title: '운이의 돌봄 달력',
                  text: `${currentDate.getFullYear()}년 ${currentDate.getMonth()+1}월 돌봄 현황입니다.`,
                });
              } catch (e) {
                console.log('Share canceled or failed', e);
              }
            } else {
              // Fallback to direct download
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `운이의돌봄달력_${currentDate.getFullYear()}년${currentDate.getMonth()+1}월.png`;
              a.click();
              URL.revokeObjectURL(url);
            }
            setIsSharing(false);
          }, 'image/png', 1.0);
        } catch(err) {
          console.error('Canvas error:', err);
          setIsSharing(false);
          alert('화면 캡쳐 중 오류가 발생했습니다.');
        }
      }, 100);
    } catch (err) {
      console.error(err);
      setIsSharing(false);
      alert('공유하기에 실패했습니다.');
    }
  };

  return (
    <div className="app-container" ref={appRef}>
      <main className="calendar-section glass-panel">
        <Calendar 
          currentDate={currentDate} 
          setCurrentDate={setCurrentDate} 
          onDateClick={handleDateClick}
          workLogs={workLogs}
          isAdmin={isAdmin}
          onAdminToggle={handleAdminToggle}
          onShare={handleShare}
          isSharing={isSharing}
          isBulkMode={isBulkMode}
          onBulkToggle={handleBulkToggle}
          selectedDates={selectedDates}
          onOpenBulkModal={() => setModalOpen(true)}
        />
      </main>
      
      <aside className="dashboard-section glass-panel">
        <Dashboard 
          currentDate={currentDate} 
          workLogs={workLogs}
        />
      </aside>

      <TimePickerModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        dates={isBulkMode ? selectedDates : (selectedDay ? [selectedDay] : [])}
        existingLog={!isBulkMode && selectedDay ? workLogs[selectedDay.formattedDate] : null}
        onSave={handleSaveTime}
        onDelete={handleDeleteTime}
      />

      {loginOpen && (
        <div className="login-overlay" onClick={resetAdminAccess}>
          <form className="login-panel glass-panel" onSubmit={handleLogin} onClick={e => e.stopPropagation()}>
            <h3>관리자 로그인</h3>
            <input
              type="email"
              placeholder="이메일"
              value={loginEmail}
              onChange={e => setLoginEmail(e.target.value)}
              autoComplete="email"
              required
            />
            <input
              type="password"
              placeholder="비밀번호"
              value={loginPassword}
              onChange={e => setLoginPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <div className="login-actions">
              <button type="button" onClick={resetAdminAccess}>취소</button>
              <button type="submit" disabled={isLoggingIn}>
                {isLoggingIn ? '로그인 중...' : '로그인'}
              </button>
            </div>
          </form>
        </div>
      )}

      {isPasswordRecovery && (
        <div className="login-overlay">
          <form className="login-panel glass-panel" onSubmit={handlePasswordUpdate}>
            <h3>새 비밀번호 설정</h3>
            <p className="login-description">앞으로 관리자 로그인에 사용할 새 비밀번호를 입력해주세요.</p>
            <input
              type="password"
              placeholder="새 비밀번호"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
            <input
              type="password"
              placeholder="새 비밀번호 확인"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
            <div className="login-actions">
              <button type="button" onClick={handleRecoveryCancel}>취소</button>
              <button type="submit" disabled={isUpdatingPassword}>
                {isUpdatingPassword ? '변경 중...' : '비밀번호 변경'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;
