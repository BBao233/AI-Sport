Component({
  properties: {
    show: {
      type: Boolean,
      value: false,
    },
    title: {
      type: String,
      value: '',
    },
    desc: {
      type: String,
      value: '',
    },
  },

  methods: {
    noop() {},

    onCloseTap() {
      this.triggerEvent('close')
    },

    onConfirmTap() {
      this.triggerEvent('confirm')
    },
  },
})
