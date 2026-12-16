Feature: Colour theme

  @REQ-044
  Scenario: Every page follows my system's colour scheme until I choose one
    Given I made a comic from the article "https://example.com/article"
    And I have never chosen a theme
    When I open my library, the comic page and the reader with a light and then a dark colour scheme on my system
    Then each page is light, then dark, without a reload
    And the "Theme" menu shows "System" chosen

  @REQ-419-1
  Scenario: Choose a theme from the header
    Given my system asks for a light colour scheme
    And I open my library
    When I choose "Dark" from the "Theme" menu in the header
    Then the page turns dark right away
    And the menu closes and the "Theme" button has focus

  @REQ-419-2
  Scenario: Light wins over a dark system
    Given my system asks for a dark colour scheme
    When I choose "Light" from the "Theme" menu in the header
    Then the page is light

  @REQ-419-3
  Scenario: My choice is remembered with no flash
    Given my system asks for a light colour scheme
    And I chose "Dark" from the "Theme" menu
    When I come back to the settings page later
    Then it is dark from the first paint, never light first
    And the "Theme" menu shows "Dark" chosen

  @REQ-419-4
  Scenario: Go back to following my system
    Given my system asks for a light colour scheme
    And I chose "Dark" from the "Theme" menu
    When I choose "System" from the "Theme" menu
    Then the page is light again

  @REQ-419-5
  Scenario: The reader follows my choice
    Given I made a comic from the article "https://example.com/article"
    And my system asks for a dark colour scheme
    And I chose "Light" from the "Theme" menu
    When I read it
    Then the reader is light

  @REQ-419-6
  Scenario: Choose a theme in the reader
    Given I made a comic from the article "https://example.com/article"
    And my system asks for a light colour scheme
    When I read it and choose "Dark" from the "Theme" menu in its header
    Then the reader turns dark right away
    And the comic page is dark when I go back to editing

  @REQ-419-7
  Scenario: The downloaded comic follows the system of whoever opens it
    Given I made a comic from the article "https://example.com/article"
    And I chose "Dark" from the "Theme" menu
    When I download it and open the file with a light, then a dark colour scheme on my system
    Then the file is light, then dark
    And it has no "Theme" menu

  @REQ-419-8
  Scenario: The Theme menu works with a keyboard and a screen reader
    Given I open my library
    When I open the "Theme" menu with the keyboard
    Then I hear three choices "System", "Light" and "Dark", with the current one chosen
    When I press Escape
    Then the menu closes, the theme is unchanged and the "Theme" button has focus
