// ========== Supabase 配置 ==========
// 请替换为你自己的配置（在 Supabase 项目 Settings > API 中找到）
const SUPABASE_URL = 'https://urkvigxxknvxtgktgdfx.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVya3ZpZ3h4a252eHRna3RnZGZ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5MjcyNzUsImV4cCI6MjA4NTUwMzI3NX0.kfOEDWoVIwT1BmH1ZiP0C2qWymOhOZv5sx9PCDAm3e8';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const { createApp } = Vue;

createApp({
    data() {
        return {
            // 认证相关
            user: null,
            loading: true,
            authMode: 'login',
            authEmail: '',
            authPassword: '',
            authError: '',
            authSuccess: '',
            authLoading: false,

            // 视图和弹窗
            currentView: 'daily',
            showAddTask: false,
            showAddProject: false,
            showAddIncome: false,
            showAddWeeklyPlan: false,
            showAddMonthlyPlan: false,
            showAddTimeLog: false,
            showEditPlan: false,
            editingProject: null,
            editingPlanData: {},
            editingPlanType: '',

            // 数据
            projects: [],
            tasks: [],
            incomeRecords: [],
            weeklyPlans: [],
            monthlyPlans: [],
            timeLogs: [],

            // 表单
            newTask: { text: '', projectId: '' },
            newProject: { name: '', type: '数字产品', description: '', monthlyTarget: 15000, potential: 'medium' },
            newIncome: { amount: 0, projectId: '', description: '', date: '' },
            newPlan: { text: '', projectId: '', priority: 'medium', estimatedHours: 2, frequency: 'daily' },
            newMonthlyPlan: { text: '', projectId: '' },
            newTimeLog: { projectId: '', hours: 1, description: '', date: '' },
            pieColors: ['#667eea', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899']
        };
    },
    computed: {
        todayDate() { return new Date().toLocaleDateString('zh-CN'); },
        todayDateISO() { return new Date().toISOString().split('T')[0]; },
        currentMonth() {
            const now = new Date();
            return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        },
        currentWeekStart() {
            const now = new Date();
            const day = now.getDay();
            const diff = now.getDate() - day + (day === 0 ? -6 : 1);
            return new Date(now.setDate(diff)).toISOString().split('T')[0];
        },
        currentWeekPlans() { return this.weeklyPlans.filter(p => p.weekStart === this.currentWeekStart); },
        currentMonthPlans() { return this.monthlyPlans.filter(p => p.month === this.currentMonth); },
        recommendedTasks() {
            const today = this.todayDateISO;
            const dayOfWeek = new Date().getDay();
            let tasks = [];
            this.currentWeekPlans.forEach(plan => {
                if (plan.frequency === 'daily') {
                    tasks.push({ id: `plan-${plan.id}-${today}`, text: plan.text, projectId: plan.projectId, completed: this.isTaskCompleted(`plan-${plan.id}-${today}`), priority: plan.priority });
                } else if (plan.frequency === 'multiple' && [1, 3, 5].includes(dayOfWeek)) {
                    tasks.push({ id: `plan-${plan.id}-${today}`, text: plan.text, projectId: plan.projectId, completed: this.isTaskCompleted(`plan-${plan.id}-${today}`), priority: plan.priority });
                } else if (plan.frequency === 'once' && !plan.done) {
                    tasks.push({ id: `plan-${plan.id}-once`, text: plan.text, projectId: plan.projectId, completed: this.isTaskCompleted(`plan-${plan.id}-once`), priority: plan.priority });
                }
            });
            const priorityOrder = { high: 0, medium: 1, low: 2 };
            return tasks.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
        },
        customTodayTasks() { return this.tasks.filter(t => t.date === this.todayDateISO && t.isCustom); },
        monthlyIncomeRecords() { return this.incomeRecords.filter(r => r.date.startsWith(this.currentMonth)).sort((a, b) => b.date.localeCompare(a.date)); },
        currentMonthIncome() { return this.monthlyIncomeRecords.reduce((sum, r) => sum + r.amount, 0); },
        goalProgress() { return Math.min(100, (this.currentMonthIncome / 90000) * 100); },
        daysRemaining() {
            const now = new Date();
            const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            return lastDay.getDate() - now.getDate();
        },
        dailyTarget() {
            const remaining = 90000 - this.currentMonthIncome;
            return this.daysRemaining > 0 ? Math.ceil(remaining / this.daysRemaining) : remaining;
        },
        todayIncome() { return this.incomeRecords.filter(r => r.date === this.todayDateISO).reduce((sum, r) => sum + r.amount, 0); },
        recordDays() { return new Set(this.monthlyIncomeRecords.map(r => r.date)).size; },
        dailyAverageIncome() { return this.recordDays === 0 ? 0 : Math.round(this.currentMonthIncome / this.recordDays); },
        projectIncomeData() {
            return this.projects.map(p => ({
                id: p.id, name: p.name,
                income: this.getProjectMonthlyIncome(p.id),
                percent: this.currentMonthIncome > 0 ? Math.round(this.getProjectMonthlyIncome(p.id) / this.currentMonthIncome * 100) : 0
            })).filter(p => p.income > 0).sort((a, b) => b.income - a.income);
        },
        pieChartGradient() {
            if (this.currentMonthIncome === 0) return '#e5e7eb';
            let gradient = 'conic-gradient(', currentAngle = 0;
            this.projectIncomeData.forEach((item, index) => {
                const angle = (item.percent / 100) * 360;
                gradient += `${this.pieColors[index % this.pieColors.length]} ${currentAngle}deg ${currentAngle + angle}deg, `;
                currentAngle += angle;
            });
            return (currentAngle < 360 ? gradient + `#e5e7eb ${currentAngle}deg 360deg)` : gradient.slice(0, -2) + ')');
        },
        projectsWithROI() {
            return this.projects.map(p => {
                const monthlyIncome = this.getProjectMonthlyIncome(p.id);
                const totalHours = this.getProjectMonthlyHours(p.id);
                return { ...p, monthlyIncome, totalHours, hourlyRate: totalHours > 0 ? Math.round(monthlyIncome / totalHours) : 0, targetPercent: p.monthlyTarget > 0 ? Math.round(monthlyIncome / p.monthlyTarget * 100) : 0 };
            }).sort((a, b) => b.hourlyRate - a.hourlyRate);
        },
        recentTimeLogs() { return [...this.timeLogs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 50); }
    },
    methods: {
        // 认证方法
        async handleAuth() {
            this.authError = '';
            this.authSuccess = '';
            this.authLoading = true;
            try {
                if (this.authMode === 'login') {
                    const { error } = await supabaseClient.auth.signInWithPassword({ email: this.authEmail, password: this.authPassword });
                    if (error) throw error;
                } else {
                    const { error } = await supabaseClient.auth.signUp({ email: this.authEmail, password: this.authPassword });
                    if (error) throw error;
                    this.authSuccess = '注册成功！请查收验证邮件后登录。';
                    this.authMode = 'login';
                }
            } catch (error) {
                this.authError = error.message === 'Invalid login credentials' ? '邮箱或密码错误' : error.message;
            }
            this.authLoading = false;
        },
        async logout() {
            await supabaseClient.auth.signOut();
            this.user = null;
            this.projects = []; this.tasks = []; this.incomeRecords = [];
            this.weeklyPlans = []; this.monthlyPlans = []; this.timeLogs = [];
        },
        async loadAllData() {
            try {
                const [projects, income, timeLogs, weeklyPlans, monthlyPlans, tasks] = await Promise.all([
                    supabaseClient.from('projects').select('*').order('created_at'),
                    supabaseClient.from('income_records').select('*').order('date', { ascending: false }),
                    supabaseClient.from('time_logs').select('*').order('date', { ascending: false }),
                    supabaseClient.from('weekly_plans').select('*').order('created_at'),
                    supabaseClient.from('monthly_plans').select('*').order('created_at'),
                    supabaseClient.from('tasks').select('*').order('date', { ascending: false })
                ]);
                this.projects = (projects.data || []).map(p => ({ id: p.id, name: p.name, type: p.type, description: p.description, monthlyTarget: p.monthly_target, potential: p.potential }));
                this.incomeRecords = (income.data || []).map(r => ({ id: r.id, projectId: r.project_id, amount: r.amount, description: r.description, date: r.date }));
                this.timeLogs = (timeLogs.data || []).map(l => ({ id: l.id, projectId: l.project_id, hours: parseFloat(l.hours), description: l.description, date: l.date }));
                this.weeklyPlans = (weeklyPlans.data || []).map(p => ({ id: p.id, projectId: p.project_id, text: p.text, priority: p.priority, estimatedHours: p.estimated_hours, frequency: p.frequency, weekStart: p.week_start, done: p.done }));
                this.monthlyPlans = (monthlyPlans.data || []).map(p => ({ id: p.id, projectId: p.project_id, text: p.text, month: p.month }));
                this.tasks = (tasks.data || []).map(t => ({ id: t.id, projectId: t.project_id, text: t.text, date: t.date, completed: t.completed, isCustom: t.is_custom }));
            } catch (e) { console.error('加载数据失败:', e); }
        },

        // 辅助方法
        getProjectName(id) { const p = this.projects.find(p => p.id === id); return p ? p.name : '未分类'; },
        getProjectMonthlyIncome(projectId) { return this.monthlyIncomeRecords.filter(r => r.projectId === projectId).reduce((sum, r) => sum + r.amount, 0); },
        getProjectMonthlyHours(projectId) { return this.timeLogs.filter(l => l.projectId === projectId && l.date.startsWith(this.currentMonth)).reduce((sum, l) => sum + l.hours, 0); },
        isTaskCompleted(taskId) { const t = this.tasks.find(t => t.id === taskId); return t ? t.completed : false; },

        // 任务操作
        async addTask() {
            if (!this.newTask.text) return;
            const task = { id: Date.now().toString(), text: this.newTask.text, projectId: this.newTask.projectId || null, date: this.todayDateISO, completed: false, isCustom: true };
            const { error } = await supabaseClient.from('tasks').insert({ id: task.id, user_id: this.user.id, project_id: task.projectId, text: task.text, date: task.date, completed: false, is_custom: true });
            if (!error) { this.tasks.push(task); this.newTask = { text: '', projectId: '' }; this.showAddTask = false; }
        },
        async deleteTask(id) {
            const { error } = await supabaseClient.from('tasks').delete().eq('id', id);
            if (!error) this.tasks = this.tasks.filter(t => t.id !== id);
        },
        async updateTaskStatus(task) {
            const existing = this.tasks.find(t => t.id === task.id);
            if (existing) {
                existing.completed = task.completed;
                await supabaseClient.from('tasks').update({ completed: task.completed }).eq('id', task.id);
            } else {
                const newTask = { id: task.id, text: task.text, projectId: task.projectId, date: this.todayDateISO, completed: task.completed, isCustom: false };
                await supabaseClient.from('tasks').insert({ id: newTask.id, user_id: this.user.id, project_id: newTask.projectId, text: newTask.text, date: newTask.date, completed: newTask.completed, is_custom: false });
                this.tasks.push(newTask);
            }
        },

        // 项目操作
        editProject(project) { this.editingProject = project; this.newProject = { ...project }; this.showAddProject = true; },
        async saveProject() {
            if (!this.newProject.name) return;
            if (this.editingProject) {
                const { error } = await supabaseClient.from('projects').update({ name: this.newProject.name, type: this.newProject.type, description: this.newProject.description, monthly_target: Number(this.newProject.monthlyTarget), potential: this.newProject.potential }).eq('id', this.editingProject.id);
                if (!error) { const idx = this.projects.findIndex(p => p.id === this.editingProject.id); if (idx !== -1) this.projects[idx] = { ...this.projects[idx], ...this.newProject, monthlyTarget: Number(this.newProject.monthlyTarget) }; }
                this.editingProject = null;
            } else {
                const { data, error } = await supabaseClient.from('projects').insert({ user_id: this.user.id, name: this.newProject.name, type: this.newProject.type, description: this.newProject.description, monthly_target: Number(this.newProject.monthlyTarget), potential: this.newProject.potential }).select().single();
                if (!error) this.projects.push({ id: data.id, name: this.newProject.name, type: this.newProject.type, description: this.newProject.description, monthlyTarget: Number(this.newProject.monthlyTarget), potential: this.newProject.potential });
            }
            this.newProject = { name: '', type: '数字产品', description: '', monthlyTarget: 15000, potential: 'medium' };
            this.showAddProject = false;
        },
        async deleteProject(id) {
            if (!confirm('确定删除此项目吗？')) return;
            const { error } = await supabaseClient.from('projects').delete().eq('id', id);
            if (!error) this.projects = this.projects.filter(p => p.id !== id);
        },

        // 收入操作
        async addIncome() {
            if (!this.newIncome.amount || !this.newIncome.projectId) return;
            const record = { amount: Number(this.newIncome.amount), projectId: this.newIncome.projectId, description: this.newIncome.description, date: this.newIncome.date || this.todayDateISO };
            const { data, error } = await supabaseClient.from('income_records').insert({ user_id: this.user.id, project_id: record.projectId, amount: record.amount, description: record.description, date: record.date }).select().single();
            if (!error) { this.incomeRecords.push({ ...record, id: data.id }); this.newIncome = { amount: 0, projectId: '', description: '', date: this.todayDateISO }; this.showAddIncome = false; }
        },
        async deleteIncome(id) {
            const { error } = await supabaseClient.from('income_records').delete().eq('id', id);
            if (!error) this.incomeRecords = this.incomeRecords.filter(r => r.id !== id);
        },

        // 时间记录操作
        async addTimeLog() {
            if (!this.newTimeLog.projectId || !this.newTimeLog.hours) return;
            const log = { projectId: this.newTimeLog.projectId, hours: Number(this.newTimeLog.hours), description: this.newTimeLog.description, date: this.newTimeLog.date || this.todayDateISO };
            const { data, error } = await supabaseClient.from('time_logs').insert({ user_id: this.user.id, project_id: log.projectId, hours: log.hours, description: log.description, date: log.date }).select().single();
            if (!error) { this.timeLogs.push({ ...log, id: data.id }); this.newTimeLog = { projectId: '', hours: 1, description: '', date: this.todayDateISO }; this.showAddTimeLog = false; }
        },
        async deleteTimeLog(id) {
            const { error } = await supabaseClient.from('time_logs').delete().eq('id', id);
            if (!error) this.timeLogs = this.timeLogs.filter(l => l.id !== id);
        },

        // 计划操作
        editPlan(plan, type) { this.editingPlanData = { ...plan }; this.editingPlanType = type; this.showEditPlan = true; },
        async addWeeklyPlan() {
            if (!this.newPlan.text) return;
            const plan = { text: this.newPlan.text, projectId: this.newPlan.projectId || null, priority: this.newPlan.priority, estimatedHours: Number(this.newPlan.estimatedHours), frequency: this.newPlan.frequency, weekStart: this.currentWeekStart, done: false };
            const { data, error } = await supabaseClient.from('weekly_plans').insert({ user_id: this.user.id, project_id: plan.projectId, text: plan.text, priority: plan.priority, estimated_hours: plan.estimatedHours, frequency: plan.frequency, week_start: plan.weekStart }).select().single();
            if (!error) { this.weeklyPlans.push({ ...plan, id: data.id }); this.newPlan = { text: '', projectId: '', priority: 'medium', estimatedHours: 2, frequency: 'daily' }; this.showAddWeeklyPlan = false; }
        },
        async addMonthlyPlan() {
            if (!this.newMonthlyPlan.text) return;
            const plan = { text: this.newMonthlyPlan.text, projectId: this.newMonthlyPlan.projectId || null, month: this.currentMonth };
            const { data, error } = await supabaseClient.from('monthly_plans').insert({ user_id: this.user.id, project_id: plan.projectId, text: plan.text, month: plan.month }).select().single();
            if (!error) { this.monthlyPlans.push({ ...plan, id: data.id }); this.newMonthlyPlan = { text: '', projectId: '' }; this.showAddMonthlyPlan = false; }
        },
        async savePlanEdit() {
            if (this.editingPlanType === 'weekly') {
                const { error } = await supabaseClient.from('weekly_plans').update({ project_id: this.editingPlanData.projectId, text: this.editingPlanData.text, priority: this.editingPlanData.priority, estimated_hours: this.editingPlanData.estimatedHours, frequency: this.editingPlanData.frequency }).eq('id', this.editingPlanData.id);
                if (!error) { const idx = this.weeklyPlans.findIndex(p => p.id === this.editingPlanData.id); if (idx !== -1) this.weeklyPlans[idx] = { ...this.editingPlanData }; }
            } else {
                const { error } = await supabaseClient.from('monthly_plans').update({ project_id: this.editingPlanData.projectId, text: this.editingPlanData.text }).eq('id', this.editingPlanData.id);
                if (!error) { const idx = this.monthlyPlans.findIndex(p => p.id === this.editingPlanData.id); if (idx !== -1) this.monthlyPlans[idx] = { ...this.editingPlanData }; }
            }
            this.showEditPlan = false;
        },
        async deletePlan(id, type) {
            const table = type === 'weekly' ? 'weekly_plans' : 'monthly_plans';
            const { error } = await supabaseClient.from(table).delete().eq('id', id);
            if (!error) {
                if (type === 'weekly') this.weeklyPlans = this.weeklyPlans.filter(p => p.id !== id);
                else this.monthlyPlans = this.monthlyPlans.filter(p => p.id !== id);
            }
        }
    },
    async mounted() {
        // 监听认证状态变化
        supabaseClient.auth.onAuthStateChange(async (event, session) => {
            this.user = session?.user || null;
            if (this.user) await this.loadAllData();
            this.loading = false;
        });
        // 初始化日期
        this.newIncome.date = this.todayDateISO;
        this.newTimeLog.date = this.todayDateISO;
    }
}).mount('#app');
