import axios from "axios";
import router from "@/router";
import i18n from "@/i18n/index.js";
import {useSettingStore} from "@/store/setting.js";

let http = axios.create({
    baseURL: import.meta.env.VITE_BASE_URL
});

// 同一页面快速切换邮箱时，前一个列表请求已经失去意义。
// 用可复用的取消键终止旧请求，并在发出请求前短暂防抖，
// 避免“所有邮件/单个邮箱”来回切换时多个列表查询同时打到 D1。
const pendingControllers = new Map();
const pendingTimers = new Map();

http.interceptors.request.use(config => {
    const { lang } = useSettingStore();
    config.headers.Authorization = `${localStorage.getItem('token')}`
    config.headers['accept-language'] = lang

    if (config.cancelKey) {
        pendingControllers.get(config.cancelKey)?.abort();
        const timer = pendingTimers.get(config.cancelKey);
        if (timer) {
            clearTimeout(timer);
            pendingTimers.delete(config.cancelKey);
        }
        const controller = new AbortController();
        pendingControllers.set(config.cancelKey, controller);
        config.signal = controller.signal;
        config.__cancelKey = config.cancelKey;

        if (config.debounceMs > 0) {
            return new Promise((resolve, reject) => {
                const timeout = setTimeout(() => {
                    pendingTimers.delete(config.cancelKey);
                    if (controller.signal.aborted) {
                        reject(new axios.CanceledError('request canceled by newer request'));
                    } else {
                        resolve(config);
                    }
                }, config.debounceMs);
                pendingTimers.set(config.cancelKey, timeout);
            })
        }
    }

    return config
})

http.interceptors.response.use((res) => {

        return new Promise((resolve, reject) => {

            const noMsg = res.config.noMsg;
            if (res.config.__cancelKey && pendingControllers.get(res.config.__cancelKey)?.signal === res.config.signal) {
                pendingControllers.delete(res.config.__cancelKey);
            }
            const data = res.data

            if (noMsg) {

                data.code === 200 ? resolve(data.data) : reject(data)

            } else if (data.code === 401) {
                ElMessage({
                    message: data.message,
                    type: 'error',
                    plain: true,
                    grouping: true,
                    repeatNum: -4,
                })
                localStorage.removeItem('token')
                router.replace('/login')
                reject(data)
            } else if (data.code === 403) {
                ElMessage({
                    message: data.message,
                    type: 'warning',
                    plain: true,
                    grouping: true,
                    repeatNum: -4,
                })
                reject(data)

            } else if (data.code === 502) {
                ElMessage({
                    dangerouslyUseHTMLString: true,
                    message: data.message,
                    type: 'error',
                    plain: true,
                    grouping: true,
                    repeatNum: -4,
                })
                reject(data)
            } else if (data.code !== 200) {
                ElMessage({
                    message: data.message,
                    type: 'error',
                    plain: true,
                    grouping: true,
                    repeatNum: -4,
                })
                reject(data)
            }
            resolve(data.data)
        })
    },
    (error) => {

        if (error.config?.__cancelKey && pendingControllers.get(error.config.__cancelKey)?.signal === error.config.signal) {
            pendingControllers.delete(error.config.__cancelKey);
        }

        // 被新请求主动取消的旧请求不显示“服务器繁忙”。
        if (error.code === 'ERR_CANCELED' || error.name === 'CanceledError') {
            return Promise.reject(error)
        }

        if (error.status === 403) {
            location.reload();
            return;
        }

        const noMsg = error.config.noMsg;

        if (noMsg) {
            return Promise.reject(error)
        } else if (error.message.includes('Network Error')) {
            ElMessage({
                message: i18n.global.t('networkErrorMsg'),
                type: 'error',
                plain: true,
                grouping: true,
                repeatNum: -4,
            })
        } else if (error.code === 'ECONNABORTED') {
            ElMessage({
                message: i18n.global.t('timeoutErrorMsg'),
                type: 'error',
                plain: true,
                grouping: true
            })
            ElMessage.error('')
        } else if (error.response) {
            ElMessage({
                message: i18n.global.t('serverBusyErrorMsg'),
                type: 'error',
                plain: true,
                grouping: true,
                repeatNum: -4,
            })
        } else {
            ElMessage({
                message: i18n.global.t('reqFailErrorMsg'),
                type: 'error',
                plain: true,
                grouping: true,
                repeatNum: -4,
            })
        }
        return Promise.reject(error)
    })

export default http
