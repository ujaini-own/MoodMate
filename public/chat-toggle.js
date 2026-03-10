// Chat Minimize/Maximize Functionality
(function () {
    const closeChatBtn = document.getElementById('close-chat-btn');
    const floatingChatBtn = document.getElementById('floating-chat-btn');
    const chatSidebar = document.querySelector('.chat-sidebar');
    const splitLayout = document.querySelector('.split-layout');

    // Close/Minimize chat
    if (closeChatBtn) {
        closeChatBtn.addEventListener('click', function () {
            chatSidebar.classList.add('minimized');
            floatingChatBtn.classList.add('visible');
            splitLayout.classList.add('chat-minimized');

            // Save state to localStorage
            localStorage.setItem('chatMinimized', 'true');
        });
    }

    // Open/Maximize chat
    if (floatingChatBtn) {
        floatingChatBtn.addEventListener('click', function () {
            chatSidebar.classList.remove('minimized');
            floatingChatBtn.classList.remove('visible');
            splitLayout.classList.remove('chat-minimized');

            // Save state to localStorage
            localStorage.setItem('chatMinimized', 'false');
        });
    }

    // Restore chat state on page load
    window.addEventListener('DOMContentLoaded', function () {
        const chatMinimized = localStorage.getItem('chatMinimized');
        if (chatMinimized === 'true') {
            chatSidebar.classList.add('minimized');
            floatingChatBtn.classList.add('visible');
            splitLayout.classList.add('chat-minimized');
        }
    });
})();

// Progress Widget Minimize/Maximize Functionality
(function() {
  const closeProgressBtn = document.getElementById('close-progress-btn');
  const floatingProgressBtn = document.getElementById('floating-progress-btn');
  const progressWidget = document.getElementById('progress-widget');
  
  // Close/Minimize progress widget
  if (closeProgressBtn) {
    closeProgressBtn.addEventListener('click', function() {
      progressWidget.classList.add('minimized');
      floatingProgressBtn.classList.add('visible');
      
      // Save state to localStorage
      localStorage.setItem('progressMinimized', 'true');
    });
  }
  
  // Open/Maximize progress widget
  if (floatingProgressBtn) {
    floatingProgressBtn.addEventListener('click', function() {
      progressWidget.classList.remove('minimized');
      floatingProgressBtn.classList.remove('visible');
      
      // Save state to localStorage
      localStorage.setItem('progressMinimized', 'false');
    });
  }
  
  // Restore progress widget state on page load
  window.addEventListener('DOMContentLoaded', function() {
    const progressMinimized = localStorage.getItem('progressMinimized');
    if (progressMinimized === 'true') {
      progressWidget.classList.add('minimized');
      floatingProgressBtn.classList.add('visible');
    }
  });
})();
