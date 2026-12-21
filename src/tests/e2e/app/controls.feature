Feature: Controls

  Buttons, fields and switches share one look (#784).

  @REQ-784-1
  Scenario Outline: Every button that shows only an icon says what it does
    Given I made a comic from the article "https://example.com/article"
    When I open <view> and move to each button that shows only an icon, with the keyboard and with the mouse
    Then each one shows its name beside it, and a screen reader reads the same name

    Examples:
      | view              |
      | my library        |
      | the comic page    |
      | the comic's panel |
      | Settings          |
