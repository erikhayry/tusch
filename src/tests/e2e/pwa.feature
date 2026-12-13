Feature: Installed app

  @REQ-479-1
  Scenario: The app icon is in the comic's colours
    Given I open my library
    When I look at the Tusch icon in every size the app offers, and in the browser tab
    Then each one is the same comic-red "T" on sunny yellow with an ink border
    And the version my phone crops to a circle or rounded square keeps the whole "T"

  @REQ-479-2
  Scenario: Add Tusch to an iPhone home screen
    Given I open my library in Safari on an iPhone
    When I add it to my home screen
    Then it gets the Tusch icon and the title "Tusch"
    And it opens as an app, without the browser's address bar

  @REQ-479-3
  Scenario: The launch screen matches the app
    Given I installed Tusch
    When I open it from my home screen
    Then the launch screen shows the Tusch icon on the same paper colour as my library

  @REQ-479-4
  Scenario: The status bar follows my system's colour scheme
    Given I have never chosen a theme
    When I open my library with a light and then a dark colour scheme on my system
    Then the browser's bar is the header's white, then its navy, matching the header

  @REQ-479-5
  Scenario: The status bar follows my theme choice
    Given my system asks for a light colour scheme
    And I open my library
    When I choose "Dark" from the "Theme" menu in the header
    Then the browser's bar turns the header's navy right away

  @REQ-479-6
  Scenario: Nothing hides under the notch
    Given I installed Tusch on a phone with a notch
    When I open my library, a comic, a panel and the reader, upright and on its side
    Then the header, the page and the reader's controls stay clear of the notch and the rounded corners
    And the page background still fills the screen behind them

  @REQ-479-7
  Scenario: Nothing hides under the home bar
    Given I installed Tusch on a phone with a home bar
    When I open a panel and the create page
    Then "Prev", "Next" and "Create comic" at the bottom stay clear of the home bar

  @REQ-479-8
  Scenario: Dialogs and the phone menu stay clear of the notch and the home bar
    Given I installed Tusch on a phone with a notch and a home bar
    When I open the phone menu and the add-panel dialog
    Then all their content and buttons stay clear of both

  @REQ-479-9
  Scenario: Without a notch nothing moves
    Given I open my library in a browser with no notch or home bar
    Then every page looks exactly as it did before
